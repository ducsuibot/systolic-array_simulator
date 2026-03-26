// CHUYỂN const THÀNH let ĐỂ CÓ THỂ THAY ĐỔI ĐƯỢC KÍCH THƯỚC CORE
let SIZE = 16; 
let ifmDataSize = 16; 
let wgtDataSize = 16; 
let zoomLevel = 1.0;

let pes = []; let ifm_fifos = []; let wgt_fifos = [];
let cycle = 0; let autoRunInterval = null;

const domPEArray = document.getElementById('pe-array');
const domIFMFifos = document.getElementById('ifm-fifos');
const domWGTFifos = document.getElementById('wgt-fifos');
const domCycle = document.getElementById('cycle-count');

// --- HỆ THỐNG ZOOM ---
function updateZoom() {
    document.documentElement.style.setProperty('--zoom', zoomLevel);
    document.getElementById('zoom-level').innerText = `${Math.round(zoomLevel * 100)}%`;
}
document.getElementById('btn-zoom-in').addEventListener('click', () => { zoomLevel = Math.min(zoomLevel + 0.1, 3.0); updateZoom(); });
document.getElementById('btn-zoom-out').addEventListener('click', () => { zoomLevel = Math.max(zoomLevel - 0.1, 0.1); updateZoom(); });
const scrollView = document.getElementById('main-scroll-view');
scrollView.addEventListener('wheel', (e) => {
    if (e.ctrlKey) {
        e.preventDefault(); 
        if (e.deltaY < 0) zoomLevel = Math.min(zoomLevel + 0.1, 3.0);
        else zoomLevel = Math.max(zoomLevel - 0.1, 0.1);
        updateZoom();
    }
}, { passive: false });

// --- KHỞI TẠO LƯỚI ---
function initSystem() {
    domPEArray.innerHTML = ''; domIFMFifos.innerHTML = ''; domWGTFifos.innerHTML = ''; pes = [];

    // Cập nhật lại Biến CSS cho kích thước PE Grid
    document.documentElement.style.setProperty('--pe-size', SIZE);

    let ifmGridCols = ifmDataSize + (SIZE - 1);
    let wgtGridRows = wgtDataSize + (SIZE - 1);
    document.documentElement.style.setProperty('--ifm-cols', ifmGridCols);
    document.documentElement.style.setProperty('--wgt-rows', wgtGridRows);

    for (let r = 0; r < SIZE; r++) {
        let row = [];
        for (let c = 0; c < SIZE; c++) {
            row.push({ ifm: 0, wgt: 0, psum: 0, next_ifm: 0, next_wgt: 0 });
            let div = document.createElement('div'); div.className = 'cell pe-cell'; div.id = `pe-${r}-${c}`;
            div.innerHTML = `<span class="val-ifm">0</span><span class="val-wgt">0</span><span class="val-psum">0</span>`;
            domPEArray.appendChild(div);
        }
        pes.push(row);
    }

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < ifmGridCols; c++) {
            let div = document.createElement('div'); div.className = 'cell fifo-empty'; div.id = `ifm-fifo-${r}-${c}`;
            div.title = "Click để sửa giá trị";
            div.addEventListener('click', () => {
                let queue_idx = (ifmGridCols - 1) - c; 
                if (queue_idx < ifm_fifos[r].length) {
                    let currentVal = ifm_fifos[r][queue_idx];
                    let newVal = prompt(`Sửa IFM (Hàng ${r}, Vị trí ${queue_idx}):`, currentVal);
                    if (newVal !== null && newVal.trim() !== "") {
                        ifm_fifos[r][queue_idx] = parseInt(newVal) || 0;
                        drawFIFOs();
                    }
                }
            });
            domIFMFifos.appendChild(div);
        }
    }

    for (let r = 0; r < wgtGridRows; r++) {
        for (let c = 0; c < SIZE; c++) {
            let div = document.createElement('div'); div.className = 'cell fifo-empty'; div.id = `wgt-fifo-${r}-${c}`;
            div.title = "Click để sửa giá trị";
            div.addEventListener('click', () => {
                let queue_idx = (wgtGridRows - 1) - r;
                if (queue_idx < wgt_fifos[c].length) {
                    let currentVal = wgt_fifos[c][queue_idx];
                    let newVal = prompt(`Sửa WGT (Cột ${c}, Vị trí ${queue_idx}):`, currentVal);
                    if (newVal !== null && newVal.trim() !== "") {
                        wgt_fifos[c][queue_idx] = parseInt(newVal) || 0;
                        drawFIFOs();
                    }
                }
            });
            domWGTFifos.appendChild(div);
        }
    }

    ifm_fifos = Array.from({length: SIZE}, () => []); wgt_fifos = Array.from({length: SIZE}, () => []);
    cycle = 0; domCycle.innerText = `Cycle: ${cycle}`;
    
    document.getElementById('btn-step').disabled = true; 
    document.getElementById('btn-auto').disabled = true;
    document.getElementById('btn-reset').disabled = true;
}

// BẮT SỰ KIỆN CẬP NHẬT THÔNG SỐ CORE & DATA
document.getElementById('btn-apply-config').addEventListener('click', () => {
    let coreVal = parseInt(document.getElementById('input-core-size').value);
    let ifmVal = parseInt(document.getElementById('input-ifm-len').value);
    let wgtVal = parseInt(document.getElementById('input-wgt-len').value);
    
    if (coreVal >= 2 && coreVal <= 64 && ifmVal >= 1 && ifmVal <= 256 && wgtVal >= 1 && wgtVal <= 256) {
        SIZE = coreVal; 
        ifmDataSize = ifmVal; 
        wgtDataSize = wgtVal; 
        initSystem();
    } else { 
        alert("Thông số không hợp lệ! Core tối đa 64, Data tối đa 256."); 
    }
});

function loadData(rawIFM, rawWGT) {
    ifm_fifos = []; wgt_fifos = [];
    for (let i = 0; i < SIZE; i++) {
        let delay = new Array(i).fill(0);
        ifm_fifos.push([...delay, ...rawIFM[i]]);
    }
    for (let j = 0; j < SIZE; j++) {
        let delay = new Array(j).fill(0);
        let columnData = [];
        for(let i=0; i<wgtDataSize; i++) columnData.push(rawWGT[i][j]);
        wgt_fifos.push([...delay, ...columnData]);
    }
    drawFIFOs();
    
    document.getElementById('btn-step').disabled = false; 
    document.getElementById('btn-auto').disabled = false;
    document.getElementById('btn-reset').disabled = false;
}

function drawFIFOs() {
    let ifmGridCols = ifmDataSize + (SIZE - 1);
    let wgtGridRows = wgtDataSize + (SIZE - 1);

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < ifmGridCols; c++) {
            let ifm_cell = document.getElementById(`ifm-fifo-${r}-${c}`);
            let ifm_queue_idx = (ifmGridCols - 1) - c; 
            if (ifm_queue_idx < ifm_fifos[r].length) {
                let val = ifm_fifos[r][ifm_queue_idx];
                ifm_cell.innerText = val; ifm_cell.className = val === 0 ? 'cell fifo-delay' : 'cell fifo-ifm-filled';
            } else { ifm_cell.innerText = ''; ifm_cell.className = 'cell fifo-empty'; }
        }
    }

    for (let r = 0; r < wgtGridRows; r++) {
        for (let c = 0; c < SIZE; c++) {
            let wgt_cell = document.getElementById(`wgt-fifo-${r}-${c}`);
            let wgt_queue_idx = (wgtGridRows - 1) - r;
            if (wgt_queue_idx < wgt_fifos[c].length) {
                let val = wgt_fifos[c][wgt_queue_idx];
                wgt_cell.innerText = val; wgt_cell.className = val === 0 ? 'cell fifo-delay' : 'cell fifo-wgt-filled';
            } else { wgt_cell.innerText = ''; wgt_cell.className = 'cell fifo-empty'; }
        }
    }
}

function clockTick() {
    cycle++; domCycle.innerText = `Cycle: ${cycle}`;

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            pes[r][c].next_ifm = (c === 0) ? (ifm_fifos[r].shift() || 0) : pes[r][c-1].ifm;
            pes[r][c].next_wgt = (r === 0) ? (wgt_fifos[c].shift() || 0) : pes[r-1][c].wgt;
        }
    }

    for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
            pes[r][c].ifm = pes[r][c].next_ifm; 
            pes[r][c].wgt = pes[r][c].next_wgt;
            pes[r][c].psum += pes[r][c].ifm * pes[r][c].wgt;

            let div = document.getElementById(`pe-${r}-${c}`);
            div.innerHTML = `<span class="val-ifm">${pes[r][c].ifm}</span><span class="val-wgt">${pes[r][c].wgt}</span><span class="val-psum">${pes[r][c].psum}</span>`;
            if (pes[r][c].ifm !== 0 || pes[r][c].wgt !== 0) div.classList.add('pe-active');
            else div.classList.remove('pe-active');
        }
    }
    drawFIFOs();
}

document.getElementById('btn-step').addEventListener('click', clockTick);

document.getElementById('btn-auto').addEventListener('click', (e) => {
    if (autoRunInterval) { 
        clearInterval(autoRunInterval); autoRunInterval = null; 
        e.target.innerText = "Auto Run"; e.target.style.backgroundColor = "#00897b"; 
    } else { 
        autoRunInterval = setInterval(clockTick, 100); 
        e.target.innerText = "Stop Auto"; e.target.style.backgroundColor = "#d32f2f"; 
    }
});

document.getElementById('btn-reset').addEventListener('click', () => {
    if (autoRunInterval) {
        clearInterval(autoRunInterval); 
        autoRunInterval = null;
        let btnAuto = document.getElementById('btn-auto');
        btnAuto.innerText = "Auto Run"; 
        btnAuto.style.backgroundColor = "#00897b";
    }
    document.getElementById('file-input').value = "";
    initSystem();
});

// TẠO DATA RANDOM TÙY BIẾN THEO CORE SIZE MỚI
document.getElementById('btn-random').addEventListener('click', () => {
    let randIFM = Array.from({length: SIZE}, () => Array.from({length: ifmDataSize}, () => Math.floor(Math.random() * 5) + 1));
    let randWGT = Array.from({length: wgtDataSize}, () => Array.from({length: SIZE}, () => Math.floor(Math.random() * 5) + 1));
    loadData(randIFM, randWGT);
});

// ĐỌC FILE DỮ LIỆU CŨNG ĐƯỢC CẬP NHẬT ĐỂ ĐỌC THEO CORE SIZE MỚI
document.getElementById('file-input').addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        const text = e.target.result;
        const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0 && !l.startsWith('#'));
        
        // FIX: IFM cần 'SIZE' dòng, WGT cần 'wgtDataSize' dòng
        const expectedLines = SIZE + wgtDataSize;
        if (lines.length < expectedLines) { 
            alert(`Lỗi: Với Core ${SIZE}x${SIZE} và WGT Data ${wgtDataSize}, file txt phải có tối thiểu ${expectedLines} dòng hợp lệ! (Thực tế: ${lines.length})`); 
            return; 
        }
        
        let fileIFM = [], fileWGT = [];
        // Đọc IFM từ file (Lấy SIZE dòng)
        for (let i = 0; i < SIZE; i++) {
            fileIFM.push(lines[i].split(/\s+/).map(Number));
        }
        // Đọc WGT từ file (Lấy wgtDataSize dòng tiếp theo)
        for (let i = 0; i < wgtDataSize; i++) {
            fileWGT.push(lines[i + SIZE].split(/\s+/).map(Number));
        }
        loadData(fileIFM, fileWGT);
    };
    reader.readAsText(file);
});

initSystem();