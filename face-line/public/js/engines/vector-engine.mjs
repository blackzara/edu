const MAX_BOUNDARY_EDGES = 500000;
const MAX_PATH_LENGTH = 32000;
const MAX_FALLBACK_POINTS_PER_LOOP = 1200;
const MIN_FALLBACK_CONTOUR_AREA = 8;
const SVG_PATH_TOO_LARGE = 'SVG 도안 데이터가 너무 큽니다. 선 추출 기준을 조절해 다시 저장해 주세요.';

function pointCoordinates(vertex, stride, scale, offsetX, offsetY) {
    const x = vertex % stride;
    const y = Math.floor(vertex / stride);
    return [x * scale + offsetX, y * scale + offsetY];
}

function formatCoordinate(value) {
    return String(Number(value.toFixed(2)));
}

export function vectorizeMask(mask, width, height, options = {}) {
    const hasExplicitTolerance = Object.prototype.hasOwnProperty.call(options, 'tolerance');
    const tolerances = hasExplicitTolerance
        ? [options.tolerance]
        : [0.75, 1.5, 3, 6, 12];
    for (const tolerance of tolerances) {
        try {
            return vectorizeMaskAtTolerance(mask, width, height, { ...options, tolerance });
        } catch (error) {
            if (!(error instanceof Error) || error.message !== SVG_PATH_TOO_LARGE) throw error;
        }
    }
    return vectorizeMaskAtTolerance(mask, width, height, {
        ...options,
        tolerance: Math.max(options.tolerance ?? 0.75, 12),
        fitToLimit: true
    });
}

function vectorizeMaskAtTolerance(mask, width, height, {
    viewBoxWidth = width,
    viewBoxHeight = height,
    fitContent = false,
    margin = 0,
    tolerance = 0.75,
    fitToLimit = false
} = {}) {
    if (!Number.isInteger(width) || !Number.isInteger(height) ||
        width < 1 || height < 1 || !(mask instanceof Uint8Array) || mask.length !== width * height) {
        throw new Error('도안 크기를 확인해 주세요.');
    }
    if (!Number.isInteger(viewBoxWidth) || !Number.isInteger(viewBoxHeight) ||
        viewBoxWidth < 1 || viewBoxHeight < 1 || !Number.isFinite(tolerance) || tolerance < 0) {
        throw new Error('SVG 좌표 설정을 확인해 주세요.');
    }

    const stride = width + 1;
    const used = new Uint8Array(stride * (height + 1) * 4);
    const isInk = (x, y) => x >= 0 && x < width && y >= 0 && y < height && mask[y * width + x] !== 0;
    let minX = width, minY = height, maxX = -1, maxY = -1;

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!isInk(x, y)) continue;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
        }
    }
    if (maxX < minX || maxY < minY) throw new Error('도안에 저장할 잉크가 없습니다.');

    const contentWidth = maxX - minX + 1;
    const contentHeight = maxY - minY + 1;
    const scale = fitContent
        ? Math.min((viewBoxWidth - 2 * margin) / contentWidth, (viewBoxHeight - 2 * margin) / contentHeight)
        : 1;
    if (!Number.isFinite(scale) || scale <= 0) throw new Error('도안 여백 설정을 확인해 주세요.');
    const offsetX = fitContent ? (viewBoxWidth - contentWidth * scale) / 2 - minX * scale : 0;
    const offsetY = fitContent ? (viewBoxHeight - contentHeight * scale) / 2 - minY * scale : 0;
    const vertexKey = (x, y, direction) => ((y * stride + x) * 4) + direction;

    function hasBoundary(x, y, direction) {
        if (direction === 0) return isInk(x, y) && !isInk(x, y - 1);
        if (direction === 1) return isInk(x - 1, y) && !isInk(x, y);
        if (direction === 2) return isInk(x - 1, y - 1) && !isInk(x - 1, y);
        return isInk(x, y - 1) && !isInk(x - 1, y - 1);
    }

    let boundaryEdgeCount = 0;
    function traceLoop(startX, startY, startDirection) {
        const startKey = vertexKey(startX, startY, startDirection);
        const points = [];
        let x = startX, y = startY, direction = startDirection;

        for (let steps = 0; steps < MAX_BOUNDARY_EDGES; steps++) {
            const key = vertexKey(x, y, direction);
            if (used[key]) throw new Error('도안 윤곽을 연결하지 못했습니다.');
            used[key] = 1;
            boundaryEdgeCount++;
            if (boundaryEdgeCount > MAX_BOUNDARY_EDGES) {
                throw new Error('도안 윤곽이 너무 복잡합니다. 선 추출 기준을 조절해 다시 저장해 주세요.');
            }
            points.push(y * stride + x);

            let nextX = x, nextY = y;
            if (direction === 0) nextX++;
            else if (direction === 1) nextY++;
            else if (direction === 2) nextX--;
            else nextY--;

            let nextDirection = -1;
            let closesLoop = false;
            const directions = [(direction + 1) % 4, direction, (direction + 3) % 4, (direction + 2) % 4];
            for (const candidate of directions) {
                if (!hasBoundary(nextX, nextY, candidate)) continue;
                const candidateKey = vertexKey(nextX, nextY, candidate);
                if (candidateKey === startKey) {
                    closesLoop = true;
                    break;
                }
                if (!used[candidateKey]) {
                    nextDirection = candidate;
                    break;
                }
            }
            if (closesLoop) return points;
            if (nextDirection < 0) throw new Error('도안 윤곽이 닫히지 않았습니다.');
            x = nextX;
            y = nextY;
            direction = nextDirection;
        }
        throw new Error('도안 윤곽이 너무 복잡합니다. 선 추출 기준을 조절해 다시 저장해 주세요.');
    }

    function distanceToSegment(vertex, start, end) {
        const px = vertex % stride, py = Math.floor(vertex / stride);
        const ax = start % stride, ay = Math.floor(start / stride);
        const bx = end % stride, by = Math.floor(end / stride);
        const dx = bx - ax, dy = by - ay;
        if (dx === 0 && dy === 0) return Math.hypot(px - ax, py - ay);
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    }

    const sourceTolerance = tolerance / scale;
    function simplifyOpen(points) {
        if (points.length <= 2 || sourceTolerance === 0) return points;
        const keep = new Uint8Array(points.length);
        keep[0] = 1;
        keep[points.length - 1] = 1;
        const stack = [[0, points.length - 1]];
        while (stack.length) {
            const [first, last] = stack.pop();
            let farthest = -1, maxDistance = sourceTolerance;
            for (let i = first + 1; i < last; i++) {
                const distance = distanceToSegment(points[i], points[first], points[last]);
                if (distance > maxDistance) {
                    maxDistance = distance;
                    farthest = i;
                }
            }
            if (farthest >= 0) {
                keep[farthest] = 1;
                stack.push([first, farthest], [farthest, last]);
            }
        }
        return points.filter((_, index) => keep[index]);
    }

    function simplifyClosed(points) {
        if (points.length <= 3 || sourceTolerance === 0) return points;
        let farthest = 1, maxDistance = -1;
        for (let i = 1; i < points.length; i++) {
            const distance = distanceToSegment(points[i], points[0], points[0]);
            if (distance > maxDistance) {
                maxDistance = distance;
                farthest = i;
            }
        }
        const first = simplifyOpen(points.slice(0, farthest + 1));
        const second = simplifyOpen(points.slice(farthest).concat(points[0]));
        const simplified = first.concat(second.slice(1, -1));
        return simplified.length >= 3 ? simplified : points;
    }

    const paths = [];
    let pathLength = 0;
    function appendLoop(startX, startY, direction) {
        const sourcePoints = traceLoop(startX, startY, direction);
        let points = simplifyClosed(sourcePoints);
        if (fitToLimit && points.length > MAX_FALLBACK_POINTS_PER_LOOP) {
            const step = points.length / MAX_FALLBACK_POINTS_PER_LOOP;
            points = Array.from(
                { length: MAX_FALLBACK_POINTS_PER_LOOP },
                (_, index) => points[Math.floor(index * step)]
            );
        }
        if (points.length < 3) return;
        const commands = [];
        let commandLength = 1;
        for (let index = 0; index < points.length; index++) {
            const vertex = points[index];
            const [x, y] = pointCoordinates(vertex, stride, scale, offsetX, offsetY);
            const command = (index === 0 ? 'M' : 'L') + formatCoordinate(x) + ' ' + formatCoordinate(y);
            commandLength += command.length;
            if (!fitToLimit && pathLength + commandLength > MAX_PATH_LENGTH) {
                throw new Error(SVG_PATH_TOO_LARGE);
            }
            commands.push(command);
        }
        const path = commands.join('') + 'Z';
        let area = 0;
        for (let index = 0; index < sourcePoints.length; index++) {
            const current = sourcePoints[index], next = sourcePoints[(index + 1) % sourcePoints.length];
            area += (current % stride) * Math.floor(next / stride) -
                (next % stride) * Math.floor(current / stride);
        }
        pathLength += commandLength;
        paths.push({ path, area: Math.abs(area) });
    }

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (!isInk(x, y)) continue;
            if (!isInk(x, y - 1) && !used[vertexKey(x, y, 0)]) appendLoop(x, y, 0);
            if (!isInk(x + 1, y) && !used[vertexKey(x + 1, y, 1)]) appendLoop(x + 1, y, 1);
            if (!isInk(x, y + 1) && !used[vertexKey(x + 1, y + 1, 2)]) appendLoop(x + 1, y + 1, 2);
            if (!isInk(x - 1, y) && !used[vertexKey(x, y + 1, 3)]) appendLoop(x, y + 1, 3);
        }
    }
    if (!paths.length) throw new Error('도안에 저장할 잉크가 없습니다.');
    if (!fitToLimit) {
        if (pathLength <= MAX_PATH_LENGTH) return paths.map(({ path }) => path).join('');
        throw new Error(SVG_PATH_TOO_LARGE);
    }

    const significantPaths = paths.filter(({ area }) => area >= MIN_FALLBACK_CONTOUR_AREA);
    const candidates = significantPaths.length ? significantPaths : paths;
    const candidateLength = candidates.reduce((total, { path }) => total + path.length, 0);
    if (candidateLength <= MAX_PATH_LENGTH) return candidates.map(({ path }) => path).join('');
    candidates.sort((a, b) => b.area - a.area);
    let remaining = MAX_PATH_LENGTH;
    const retained = [];
    for (const { path } of candidates) {
        if (path.length > remaining) continue;
        retained.push(path);
        remaining -= path.length;
    }
    if (!retained.length) throw new Error(SVG_PATH_TOO_LARGE);
    return retained.join('');
}
