// Biến trạng thái của 3D Conv
let c_IFM = [], c_WGT = [], c_OFM = [], pad_IFM = [];
let c_W = 5, c_K = 3, c_P = 1, c_S = 1, c_OUT = 3;
let c_Cin = 3, c_Cout = 2; 

let curr_ox = 0; 
let curr_oy = 0; 
let conv_step = 0;
let convAutoInterval = null;
let view_filter = 0; 

// Hệ thống Zoom cho Conv
let convZoomLevel = 1.0;
const domConvScrollView = document.getElementById('conv-scroll-view');

const domIfmWrap = document.getElementById('conv-ifm-wrapper');
const domWgtWrap = document.getElementById('conv-wgt-wrapper');
const domOfmWrap = document.getElementById('conv-ofm-wrapper');
const domConvLog = document.getElementById('conv-log-body');
const domOfmInfo = document.getElementById('conv-ofm-info');
const domFilterSelect = document.getElementById('filter-selector');

// --- HỆ THỐNG ZOOM ---
function updateConvZoom() {
    document.documentElement.style.setProperty('--conv-zoom', convZoomLevel);
    document.getElementById('conv-zoom-level').innerText = `${Math.round(convZoomLevel * 100)}%`;
}
document.getElementById('btn-conv-zoom-in').addEventListener('click', () => { convZoomLevel = Math.min(convZoomLevel + 0.1, 3.0); updateConvZoom(); });
document.getElementById('btn-conv-zoom-out').addEventListener('click', () => { convZoomLevel = Math.max(convZoomLevel - 0.1, 0.2); updateConvZoom(); });

// Hỗ trợ Touchpad (Pinch-to-zoom) hoặc Ctrl + Wheel
domConvScrollView.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
        e.preventDefault(); 
        if (e.deltaY < 0) convZoomLevel = Math.min(convZoomLevel + 0.1, 3.0);
        else convZoomLevel = Math.max(convZoomLevel - 0.1, 0.2);
        updateConvZoom();
    }
}, { passive: false });


function rand3D(channels, size, maxVal) {
    return Array.from({length: channels}, () => 
        Array.from({length: size}, () => 
            Array.from({length: size}, () => Math.floor(Math.random() * maxVal) + 1)));
}
function rand4D(filters, channels, size, maxVal) {
    return Array.from({length: filters}, () => rand3D(channels, size, maxVal));
}

function initConv() {
    c_W = parseInt(document.getElementById('conv-ifm-size').value);
    c_K = parseInt(document.getElementById('conv-k-size').value);
    c_P = parseInt(document.getElementById('conv-pad').value);
    c_S = parseInt(document.getElementById('conv-stride').value);
    c_Cin = parseInt(document.getElementById('conv-cin').value);
    c_Cout = parseInt(document.getElementById('conv-cout').value);

    c_OUT = Math.floor((c_W - c_K + 2 * c_P) / c_S) + 1;
    domOfmInfo.innerText = `Output Size: ${c_OUT}x${c_OUT} x ${c_Cout} Filters`;

    if (c_OUT <= 0) { alert("Lỗi: Kernel quá lớn!"); return; }

    document.getElementById('label-cin').innerText = c_Cin;
    document.getElementById('label-wgt-cin').innerText = c_Cin;

    c_IFM = rand3D(c_Cin, c_W, 5); 
    c_WGT = rand4D(c_Cout, c_Cin, c_K, 5); 
    c_OFM = Array.from({length: c_Cout}, () => Array.from({length: c_OUT}, () => Array(c_OUT).fill(0)));

    let paddedSize = c_W + 2 * c_P;
    pad_IFM = Array.from({length: c_Cin}, () => Array.from({length: paddedSize}, () => Array(paddedSize).fill(0)));
    
    for (let c = 0; c < c_Cin; c++) {
        for (let r = 0; r < c_W; r++) {
            for (let col = 0; col < c_W; col++) {
                pad_IFM[c][r + c_P][col + c_P] = c_IFM[c][r][col];
            }
        }
    }

    domFilterSelect.innerHTML = '';
    for(let f=0; f<c_Cout; f++) {
        let opt = document.createElement('option');
        opt.value = f; opt.innerText = `Filter ${f}`;
        domFilterSelect.appendChild(opt);
    }
    view_filter = 0;
    domFilterSelect.value = 0;

    curr_ox = 0; curr_oy = 0; conv_step = 0;
    domConvLog.innerHTML = ""; 
    drawConvGrids();
    
    document.getElementById('btn-conv-step').disabled = false;
    document.getElementById('btn-conv-auto').disabled = false;
}

function drawConvGrids() {
    let paddedSize = c_W + 2 * c_P;
    domIfmWrap.innerHTML = ''; domWgtWrap.innerHTML = ''; domOfmWrap.innerHTML = '';

    // 1. Vẽ các Kênh IFM
    for (let c = 0; c < c_Cin; c++) {
        let container = document.createElement('div'); container.className = 'channel-container';
        container.innerHTML = `<div class="channel-label">Channel ${c}</div>`;
        let grid = document.createElement('div'); grid.className = 'conv-grid';
        grid.style.gridTemplateColumns = `repeat(${paddedSize}, 32px)`;
        
        for (let r = 0; r < paddedSize; r++) {
            for (let col = 0; col < paddedSize; col++) {
                let div = document.createElement('div'); div.className = 'conv-cell';
                div.id = `c-ifm-${c}-${r}-${col}`;
                div.innerText = pad_IFM[c][r][col];
                
                let isPad = (r < c_P || r >= c_W + c_P || col < c_P || col >= c_W + c_P);
                if (isPad) {
                    div.classList.add('conv-cell-pad');
                } else {
                    // Cho phép sửa các Pixel thuộc Input thật (Không phải Padding)
                    div.classList.add('conv-cell-editable');
                    div.title = "Click để sửa IFM";
                    div.addEventListener('click', () => {
                        let r_core = r - c_P; let col_core = col - c_P;
                        let newVal = prompt(`Sửa IFM (Kênh ${c}, Tọa độ thật: y=${r_core}, x=${col_core}):`, c_IFM[c][r_core][col_core]);
                        if (newVal !== null && newVal.trim() !== "") {
                            let parsed = parseFloat(newVal) || 0;
                            c_IFM[c][r_core][col_core] = parsed;
                            pad_IFM[c][r][col] = parsed; // Cập nhật luôn lên bản Padded
                            drawConvGrids();
                        }
                    });
                }
                grid.appendChild(div);
            }
        }
        container.appendChild(grid); domIfmWrap.appendChild(container);
    }

    // 2. Vẽ các Kênh Weight
    for (let c = 0; c < c_Cin; c++) {
        let container = document.createElement('div'); container.className = 'channel-container';
        container.innerHTML = `<div class="channel-label" style="color:#388e3c">WGT Ch ${c}</div>`;
        let grid = document.createElement('div'); grid.className = 'conv-grid';
        grid.style.gridTemplateColumns = `repeat(${c_K}, 32px)`;
        
        for (let r = 0; r < c_K; r++) {
            for (let col = 0; col < c_K; col++) {
                let div = document.createElement('div'); div.className = 'conv-cell conv-cell-editable';
                div.style.color = '#388e3c'; div.id = `c-wgt-${c}-${r}-${col}`;
                div.innerText = c_WGT[view_filter][c][r][col];
                div.title = "Click để sửa Weight";
                
                // Sự kiện sửa Weight
                div.addEventListener('click', () => {
                    let newVal = prompt(`Sửa WGT (Filter ${view_filter}, Kênh ${c}, y=${r}, x=${col}):`, c_WGT[view_filter][c][r][col]);
                    if (newVal !== null && newVal.trim() !== "") {
                        c_WGT[view_filter][c][r][col] = parseFloat(newVal) || 0;
                        drawConvGrids();
                    }
                });
                grid.appendChild(div);
            }
        }
        container.appendChild(grid); domWgtWrap.appendChild(container);
    }

    // 3. Vẽ OFM 
    let container = document.createElement('div'); container.className = 'channel-container';
    container.innerHTML = `<div class="channel-label" style="color:#c62828">Filter ${view_filter} Output</div>`;
    let grid = document.createElement('div'); grid.className = 'conv-grid';
    grid.style.gridTemplateColumns = `repeat(${c_OUT}, 32px)`;
    
    for (let r = 0; r < c_OUT; r++) {
        for (let col = 0; col < c_OUT; col++) {
            let div = document.createElement('div'); div.className = 'conv-cell';
            div.style.color = '#c62828'; div.id = `c-ofm-${r}-${col}`;
            div.innerText = c_OFM[view_filter][r][col] !== 0 ? c_OFM[view_filter][r][col] : '?';
            grid.appendChild(div);
        }
    }
    container.appendChild(grid); domOfmWrap.appendChild(container);
}

function stepConv() {
    if (curr_oy >= c_OUT) {
        alert("Đã hoàn thành!");
        if (convAutoInterval) clearInterval(convAutoInterval);
        return;
    }
    conv_step++;

    document.querySelectorAll('.conv-ifm-active').forEach(el => el.classList.remove('conv-ifm-active'));
    document.querySelectorAll('.conv-ofm-active').forEach(el => el.classList.remove('conv-ofm-active'));

    let start_y = curr_oy * c_S; let start_x = curr_ox * c_S;
    let equationHtml = "";

    for (let f = 0; f < c_Cout; f++) {
        let psum = 0;
        let isViewedFilter = (f === view_filter); 

        for (let c = 0; c < c_Cin; c++) {
            if (isViewedFilter && c > 0) equationHtml += "<br><b>+</b> "; 

            for (let kr = 0; kr < c_K; kr++) {
                for (let kc = 0; kc < c_K; kc++) {
                    let ifm_val = pad_IFM[c][start_y + kr][start_x + kc];
                    let wgt_val = c_WGT[f][c][kr][kc];
                    psum += ifm_val * wgt_val;

                    if (isViewedFilter) {
                        let ifm_div = document.getElementById(`c-ifm-${c}-${start_y + kr}-${start_x + kc}`);
                        if (ifm_div) ifm_div.classList.add('conv-ifm-active');
                        
                        equationHtml += `<span class="eq-term">${ifm_val}×${wgt_val}</span>`;
                        if (!(kr === c_K - 1 && kc === c_K - 1)) equationHtml += " + ";
                    }
                }
            }
        }
        
        c_OFM[f][curr_oy][curr_ox] = psum;

        if (isViewedFilter) {
            let ofm_div = document.getElementById(`c-ofm-${curr_oy}-${curr_ox}`);
            if (ofm_div) {
                ofm_div.innerText = psum;
                ofm_div.classList.add('conv-ofm-active');
            }
            
            let tr = document.createElement('tr');
            tr.innerHTML = `<td>${conv_step}</td><td><b>F${f} (${curr_oy}, ${curr_ox})</b></td><td class="equation">${equationHtml}</td><td class="result-bold">${psum}</td>`;
            domConvLog.appendChild(tr);
            tr.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
    }

    curr_ox++;
    if (curr_ox >= c_OUT) { curr_ox = 0; curr_oy++; }
}

document.getElementById('btn-conv-apply').addEventListener('click', initConv);
document.getElementById('btn-conv-step').addEventListener('click', stepConv);

document.getElementById('btn-conv-auto').addEventListener('click', (e) => {
    if (convAutoInterval) { clearInterval(convAutoInterval); convAutoInterval = null; e.target.innerText = "Auto Run"; e.target.classList.remove("btn-danger"); } 
    else {
        if (curr_oy >= c_OUT) initConv(); 
        convAutoInterval = setInterval(stepConv, 600); // 600ms
        e.target.innerText = "Stop Auto"; e.target.classList.add("btn-danger");
    }
});

document.getElementById('btn-conv-reset').addEventListener('click', () => {
    if (convAutoInterval) { clearInterval(convAutoInterval); convAutoInterval = null; document.getElementById('btn-conv-auto').innerText = "Auto Run"; }
    initConv();
});

domFilterSelect.addEventListener('change', (e) => {
    view_filter = parseInt(e.target.value);
    drawConvGrids(); 
});

initConv();