import { state } from './core/state.js';
import { els } from './core/dom.js';
import { renderStampPreview } from './engines/stamp-engine.js';
import { SIZE_UNITS, STAMP_PRINT_DPI, updateDimensionDisplay } from './ui/viewport-ui.js';

function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

function canSaveStampAlone() {
    return state.currentSlide === 3 && state.stampLayers.some((l) => l.type !== 'image');
}

function getSvgPhysicalAttrs(wPx, hPx) {
    const unit = SIZE_UNITS[state.sizeUnitIdx];
    if (unit === 'px') return { width: String(Math.round(wPx)), height: String(Math.round(hPx)) };
    const mmW = (wPx / STAMP_PRINT_DPI) * 25.4;
    const mmH = (hPx / STAMP_PRINT_DPI) * 25.4;
    if (unit === 'mm') return { width: mmW.toFixed(1) + 'mm', height: mmH.toFixed(1) + 'mm' };
    return { width: (mmW / 10).toFixed(2) + 'cm', height: (mmH / 10).toFixed(2) + 'cm' };
}

function buildRleSvg(width, height, physAttrs, fillColor, isInkPixel) {
    const paths = [];
    for (let y = 0; y < height; y++) {
        let rs = -1;
        for (let x = 0; x <= width; x++) {
            const ink = x < width && isInkPixel(x, y);
            if (ink && rs === -1) {
                rs = x;
            } else if (!ink && rs !== -1) {
                paths.push(`M${rs} ${y}h${x - rs}v1h-${x - rs}Z`);
                rs = -1;
            }
        }
    }

    const ns = 'http://www.w3.org/2000/svg';
    const svgEl = document.createElementNS(ns, 'svg');
    svgEl.setAttribute('xmlns', ns);
    svgEl.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svgEl.setAttribute('width', physAttrs.width);
    svgEl.setAttribute('height', physAttrs.height);

    const pathEl = document.createElementNS(ns, 'path');
    pathEl.setAttribute('d', paths.join(''));
    pathEl.setAttribute('fill', fillColor);
    pathEl.setAttribute('shape-rendering', 'crispEdges');
    svgEl.appendChild(pathEl);

    return new XMLSerializer().serializeToString(svgEl);
}

function buildStampSvg() {
    renderStampPreview(updateDimensionDisplay);
    const w = els.stampCanvas.width;
    const h = els.stampCanvas.height;
    const imgData = els.stampCanvas.getContext('2d').getImageData(0, 0, w, h).data;
    const phys = getSvgPhysicalAttrs(state.lastDimPx.w || w, state.lastDimPx.h || h);

    return buildRleSvg(w, h, phys, state.stampColor, (x, y) => imgData[(y * w + x) * 4 + 3] > 128);
}

// 로컬 저장과 파일 저장에 같은 SVG 원문을 사용한다. 한글놀이의 도장 목록과 별도 관리한다.
const SVG_KEY = 'face-line.engraving.svg.v1';

function buildCurrentSvg() {
    if (state.currentSlide === 3) return buildStampSvg();
    const { width, height } = els.engraveCanvas;
    return buildRleSvg(width, height, getSvgPhysicalAttrs(width, height),
        state.engraveColor, (x, y) => state.engraveInk[y * width + x] === 0);
}

export function initExportEvents() {
    // 한글놀이 내부에서 실행된 경우에만 저장 완료를 부모 화면에 알린다.
    const fromHangul = window.parent !== window &&
        new URLSearchParams(location.search).get('from') === 'hangul-play';
    if (fromHangul) {
        document.querySelector('#svgSaveDialog small').textContent = '한글놀이에서 확인을 눌러 도장을 저장하면 임시 SVG가 삭제됩니다.';
        document.getElementById('saveSvgLocal').textContent = '브라우저에 저장 후 한글놀이로 돌아가기';
    }

    els.saveWhitePng.addEventListener('click', () => {
        if (state.currentSlide === 0) {
            if (!state.sourceCanvasSafe) return alert('먼저 사진을 선택해 주세요.');
            const t = document.createElement('canvas');
            t.width = els.origCanvas.width;
            t.height = els.origCanvas.height;
            const ctx = t.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, t.width, t.height);
            ctx.drawImage(els.origCanvas, 0, 0);
            triggerDownload(t.toDataURL('image/png'), 'photo_retouched_white.png');
            return;
        }
        if (!state.lastSketchGray && !canSaveStampAlone()) {
            return alert('먼저 사진을 선택하거나 도장 테두리·문구를 추가해 주세요.');
        }
        const src = state.currentSlide === 3 ? els.stampCanvas : els.sketchCanvas;
        if (state.currentSlide === 3) renderStampPreview(updateDimensionDisplay);
        const t = document.createElement('canvas');
        t.width = src.width;
        t.height = src.height;
        const ctx = t.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, t.width, t.height);
        ctx.drawImage(src, 0, 0);
        triggerDownload(t.toDataURL('image/png'), state.currentSlide === 3 ? 'stamp_white.png' : 'pencil_sketch_white.png');
    });

    els.saveTransPng.addEventListener('click', () => {
        if (state.currentSlide === 0) {
            if (!state.sourceCanvasSafe) return alert('먼저 사진을 선택해 주세요.');
            triggerDownload(els.origCanvas.toDataURL('image/png'), 'photo_retouched.png');
            return;
        }
        if (!state.lastSketchGray && !canSaveStampAlone()) {
            return alert('먼저 사진을 선택하거나 도장 테두리·문구를 추가해 주세요.');
        }
        if (state.currentSlide === 3) {
            renderStampPreview(updateDimensionDisplay);
            triggerDownload(els.stampCanvas.toDataURL('image/png'), 'stamp_transparent.png');
            return;
        }
        triggerDownload(els.sketchCanvas.toDataURL('image/png'), 'pencil_sketch_transparent.png');
    });

    els.saveEngraveSvg.addEventListener('click', () => {
        if (!state.lastSketchGray && !canSaveStampAlone()) {
            return alert('먼저 사진을 선택하거나 도장 테두리·문구를 추가해 주세요.');
        }
        error.hidden = true;
        dialog.showModal();
    });

    const dialog = document.getElementById('svgSaveDialog');
    const error = document.getElementById('svgSaveError');

    document.getElementById('saveSvgLocal').addEventListener('click', () => {
        try {
            if (localStorage.getItem(SVG_KEY) !== null &&
                !confirm('이 브라우저에 저장한 SVG를 새 SVG로 바꿀까요?')) return;
            // 기존 값을 먼저 지우지 않는다. 용량 초과 시 이전 SVG가 유지된다.
            localStorage.setItem(SVG_KEY, buildCurrentSvg());
        } catch {
            error.textContent = '브라우저에 저장하지 못했습니다. 저장 공간이나 권한을 확인하거나 파일로 저장해 주세요.';
            error.hidden = false;
            return;
        }
        dialog.close();
        if (fromHangul) {
            window.parent.postMessage({ type: 'face-line:svg-saved' }, location.origin);
            return;
        }
        alert('이 브라우저에 SVG를 저장했습니다.');
    });

    document.getElementById('saveSvgFile').addEventListener('click', () => {
        try {
            const blob = new Blob([buildCurrentSvg()], { type: 'image/svg+xml;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            try {
                triggerDownload(url, state.currentSlide === 3 ? 'stamp_engraving.svg' : 'pencil_sketch_engraving.svg');
            } finally {
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            dialog.close();
        } catch {
            error.textContent = 'SVG 파일을 만들지 못했습니다. 편집 내용을 확인해 주세요.';
            error.hidden = false;
        }
    });
}
