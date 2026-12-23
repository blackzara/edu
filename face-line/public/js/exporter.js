import { state } from './core/state.js';
import { els } from './core/dom.js';
import { renderStampPreview } from './engines/stamp-engine.js';
import { vectorizeMask } from './engines/vector-engine.mjs';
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

function buildVectorSvg(width, height, physAttrs, fillColor, isInkPixel, viewBox = { width, height }) {
    const mask = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            mask[y * width + x] = isInkPixel(x, y) ? 1 : 0;
        }
    }
    const path = vectorizeMask(mask, width, height, {
        viewBoxWidth: viewBox.width,
        viewBoxHeight: viewBox.height,
        fitContent: viewBox.fitContent,
        margin: viewBox.margin
    });
    const ns = 'http://www.w3.org/2000/svg';
    const svgEl = document.createElementNS(ns, 'svg');
    svgEl.setAttribute('xmlns', ns);
    svgEl.setAttribute('data-format', 'face-line-vector-v1');
    svgEl.setAttribute('viewBox', `0 0 ${viewBox.width} ${viewBox.height}`);
    svgEl.setAttribute('width', physAttrs.width);
    svgEl.setAttribute('height', physAttrs.height);

    const pathEl = document.createElementNS(ns, 'path');
    pathEl.setAttribute('d', path);
    pathEl.setAttribute('fill', fillColor);
    pathEl.setAttribute('fill-rule', 'evenodd');
    svgEl.appendChild(pathEl);

    return new XMLSerializer().serializeToString(svgEl);
}

function buildStampSvg({ excludeTextLayerId = null } = {}) {
    renderStampPreview(updateDimensionDisplay, { excludeTextLayerId });
    try {
        const w = els.stampCanvas.width;
        const h = els.stampCanvas.height;
        const imgData = els.stampCanvas.getContext('2d').getImageData(0, 0, w, h).data;
        const phys = getSvgPhysicalAttrs(state.lastDimPx.w || w, state.lastDimPx.h || h);
        return buildVectorSvg(
            w,
            h,
            phys,
            state.stampColor,
            (x, y) => imgData[(y * w + x) * 4 + 3] > 128,
            { width: 400, height: 400, fitContent: true, margin: 12 }
        );
    } finally {
        if (excludeTextLayerId !== null) renderStampPreview(updateDimensionDisplay);
    }
}

function buildCurrentSvg({ excludeStampTextLayerId = null } = {}) {
    if (state.currentSlide === 3) return buildStampSvg({ excludeTextLayerId: excludeStampTextLayerId });
    const { width, height } = els.engraveCanvas;
    return buildVectorSvg(width, height, getSvgPhysicalAttrs(width, height),
        state.engraveColor, (x, y) => state.engraveInk[y * width + x] === 0);
}

function getFirstStampTextLayer() {
    return state.stampLayers.find((layer) =>
        layer.type === 'text' && typeof layer.text === 'string' && layer.text.trim()
    ) || null;
}

function downloadSvg(svg) {
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
        triggerDownload(url, state.currentSlide === 3 ? 'stamp_engraving.svg' : 'pencil_sketch_engraving.svg');
    } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export function initExportEvents() {
    const embedded = window.parent !== window;
    const returnButton = document.getElementById('returnToParentBtn');
    const error = document.getElementById('svgSaveError');
    let parentOrigin = '';
    let requestId = '';
    let separateStampText = false;
    let includeStampTextMetadata = false;

    if (embedded) {
        returnButton.hidden = false;
        returnButton.disabled = true;
        window.addEventListener('message', (event) => {
            if (event.source !== window.parent || event.origin === 'null' ||
                event.data?.type !== 'face-line:connect' ||
                typeof event.data.requestId !== 'string' || !event.data.requestId ||
                event.data.requestId.length > 128) return;
            parentOrigin = event.origin;
            requestId = event.data.requestId;
            separateStampText = event.data.separateStampText === true;
            includeStampTextMetadata = event.data.includeStampTextMetadata === true;
            returnButton.disabled = false;
        });
        returnButton.addEventListener('click', () => {
            if (!parentOrigin || !requestId) return;
            window.parent.postMessage({ type: 'face-line:return', requestId }, parentOrigin);
        });
    }

    els.saveEngraveSvg.addEventListener('click', () => {
        if (!state.lastSketchGray && !canSaveStampAlone()) {
            return alert('먼저 사진을 선택하거나 도장 테두리·문구를 추가해 주세요.');
        }
        error.hidden = true;
        if (embedded && (!parentOrigin || !requestId)) {
            error.textContent = '부모 화면과 연결되지 않았습니다. 화면을 다시 열어 주세요.';
            error.hidden = false;
            return;
        }
        const sendStampTextMetadata = embedded && (separateStampText || includeStampTextMetadata);
        const firstStampTextLayer = sendStampTextMetadata && state.currentSlide === 3
            ? getFirstStampTextLayer()
            : null;
        let svg;
        try {
            svg = buildCurrentSvg({
                excludeStampTextLayerId: separateStampText ? firstStampTextLayer?.id ?? null : null
            });
        } catch (cause) {
            error.textContent = cause instanceof Error ? cause.message : 'SVG를 만들지 못했습니다. 편집 내용을 확인해 주세요.';
            error.hidden = false;
            return;
        }

        if (embedded) {
            const message = { type: 'face-line:svg-ready', requestId, svg };
            if (sendStampTextMetadata) {
                message.stampText = firstStampTextLayer?.text.trim() || '';
            }
            window.parent.postMessage(message, parentOrigin);
            return;
        }

        try {
            downloadSvg(svg);
        } catch (cause) {
            error.textContent = cause instanceof Error ? cause.message : 'SVG 파일을 만들지 못했습니다.';
            error.hidden = false;
        }
    });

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

}
