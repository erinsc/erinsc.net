import { Vec2 } from "./vec2.js";
const RADIUS = 25;
const LINE = 5;
const EDGE = RADIUS * 2 + LINE * 2;
const SPEED = 1 / 25;
export const INFLUENCE = RADIUS * RADIUS * 8;
function expect(value, msg = "unexpected null type") {
    if (value == null)
        throw new Error(msg);
    return value;
}
export class Term {
    constructor(pos = new Vec2(0, 0)) {
        this.pos = pos;
        this.offset = new Vec2(0, 0);
    }
    // Move a Term towards pos + offset
    step(pos) {
        pos.addAssign(this.offset);
        this.pos.subAssign(this.pos.sub(pos).multAssign(SPEED));
    }
    setPos(pos) {
        pos.addAssign(this.offset);
        this.pos.set(pos.x, pos.y);
    }
    // Get total height of the subtree. ignores shared links
    getHeight() {
        return 1;
    }
    // Returns a list of max widths from the left and right of this Term for every height
    // Includes itself
    setOffset(level, levels) {
        return [[0, 0]];
    }
    drawTerm(parent, ctx, style) {
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, RADIUS, 0, Math.PI * 2);
        ctx.fillStyle = style.backgroundColor;
        ctx.lineWidth = 6;
        ctx.fill();
        ctx.strokeStyle = style.borderTopColor;
        ctx.stroke();
    }
    copy(relables) {
        return new Term(this.pos.copy());
    }
    reduce(pos) {
        return false;
    }
    replace(from, to) {
        return null;
    }
}
// Represents an abstraction Term
export class AbsTerm extends Term {
    constructor(shr, body, pos = new Vec2(0, 0)) {
        super(pos);
        this.shr = shr;
        this.body = body;
    }
    step(pos) {
        super.step(pos);
        this.shr.step(pos.copy());
        this.body.step(pos);
    }
    setPos(pos) {
        super.setPos(pos);
        this.shr.setPos(pos.copy());
        this.body.setPos(pos);
    }
    getHeight() {
        return this.body.getHeight() + 2;
    }
    // Body is shifted to the right by EDGE
    // Var is shifted all the way below the body
    setOffset(level, levels) {
        var widths = [[0, 0]];
        const right_height = this.body.getHeight();
        levels.set(this.shr, right_height + level + 1);
        const right = this.body.setOffset(level + 1, levels);
        var shift = -Infinity;
        for (var i = 0; i < right.length; i++) {
            shift = Math.max(shift, -right[i][0]);
        }
        shift += EDGE;
        for (var i = 0; i < right.length; i++) {
            const r = right[i][1] + shift;
            widths.push([0, r]);
        }
        if (right.length < right_height)
            widths.push([0, 0]);
        this.body.offset.set(shift, EDGE);
        this.shr.offset.set(0, (right_height) * EDGE);
        widths[0][1] = shift;
        console.log("ABS", widths);
        return widths;
    }
    drawTerm(parent, ctx, style) {
        if (parent) {
            const start = parent.pos;
            const end = this.pos;
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            ctx.arcTo(end.x, start.y, end.x, end.y, RADIUS);
            ctx.lineTo(end.x, end.y);
            ctx.strokeStyle = style.color;
            ctx.lineWidth = 6;
            ctx.stroke();
        }
        this.body?.drawTerm(this, ctx, style);
        this.shr?.drawTerm(this, ctx, style);
        ctx.beginPath();
        ctx.roundRect(this.pos.x - RADIUS, this.pos.y - RADIUS, RADIUS * 2, RADIUS * 2, RADIUS / 2);
        ctx.fillStyle = style.backgroundColor;
        ctx.lineWidth = 6;
        ctx.fill();
        ctx.strokeStyle = style.borderTopColor;
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = style.borderTopColor;
        ctx.fillStyle = style.borderTopColor;
        ctx.lineWidth = 3;
        ctx.strokeText("λ", this.pos.x, this.pos.y + 2);
        ctx.fillText("λ", this.pos.x, this.pos.y + 2);
    }
    copy(shares) {
        const copied_shr = new ShareTerm(this.shr.label, this.shr.pos.copy());
        shares.set(this.shr, copied_shr);
        const body = this.body.copy(shares);
        const copied = new AbsTerm(copied_shr, body, this.pos.copy());
        shares.delete(this.shr);
        return copied;
    }
    reduce(pos) {
        const body = this.body.reduce(pos);
        if (body === true)
            return true;
        if (body) {
            this.body = body;
            return true;
        }
        return false;
    }
    replace(from, to) {
        const body = this.body.replace(from, to);
        if (body)
            this.body = body;
        return null;
    }
}
// Represents an application
export class AppTerm extends Term {
    constructor(func, arg, pos = new Vec2(0, 0)) {
        super(pos);
        this.func = func;
        this.arg = arg;
    }
    step(pos) {
        super.step(pos);
        this.func.step(pos.copy());
        this.arg.step(pos);
    }
    setPos(pos) {
        super.setPos(pos);
        this.func.setPos(pos.copy());
        this.arg.setPos(pos);
    }
    getHeight() {
        return Math.max(this.func.getHeight(), this.arg.getHeight()) + 1;
    }
    setOffset(level, levels) {
        const left = this.func.setOffset(level + 1, levels);
        const right = this.arg.setOffset(level + 1, levels);
        const min_height = Math.min(left.length, right.length);
        // Find the widest distance between the trees, at equal levels
        var shift = 0;
        for (var i = 0; i < min_height; i++) {
            const current = left[i][1] - right[i][0];
            shift = Math.max(shift, current);
        }
        // Includes padding and shift from center
        shift = Math.max(EDGE, (shift + EDGE) / 2);
        // build width graph, first from both sides...
        var widths = [[0, 0]];
        for (var i = 0; i < min_height; i++) {
            const l = left[i][0] - shift;
            const r = right[i][1] + shift;
            widths.push([l, r]);
        }
        // Then complete whichever branch was longer
        for (var i = min_height; i < left.length; i++) {
            const l = left[i][0] - shift;
            const r = left[i][1] - shift;
            widths.push([l, r]);
        }
        for (var i = min_height; i < right.length; i++) {
            const l = right[i][0] + shift;
            const r = right[i][1] + shift;
            widths.push([l, r]);
        }
        // Set offsets of kids
        this.func.offset.set(-shift, EDGE);
        this.arg.offset.set(shift, EDGE);
        widths[0] = [-shift, shift];
        console.log("APP", widths);
        return widths;
    }
    drawTerm(parent, ctx, style) {
        if (parent) {
            const start = parent.pos;
            const end = this.pos;
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            ctx.arcTo(end.x, start.y, end.x, end.y, RADIUS);
            ctx.lineTo(end.x, end.y);
            ctx.strokeStyle = style.color;
            ctx.lineWidth = 6;
            ctx.stroke();
        }
        this.arg.drawTerm(this, ctx, style);
        this.func.drawTerm(this, ctx, style);
        ctx.beginPath();
        ctx.arc(this.pos.x, this.pos.y, RADIUS, 0, Math.PI * 2);
        ctx.strokeStyle = style.borderTopColor;
        if (this.func instanceof AbsTerm || this.func instanceof NamedTerm)
            ctx.fillStyle = style.color;
        else
            ctx.fillStyle = style.backgroundColor;
        ctx.lineWidth = 6;
        ctx.fill();
        ctx.stroke();
    }
    copy(shares) {
        const func = this.func.copy(shares);
        const arg = this.arg.copy(shares);
        return new AppTerm(func, arg, this.pos.copy());
    }
    reduce(pos) {
        const func = this.func.reduce(pos);
        if (func === true)
            return true;
        if (func) {
            this.func = func;
            return true;
        }
        const arg = this.arg.reduce(pos);
        if (arg === true)
            return true;
        if (arg) {
            this.arg = arg;
            return true;
        }
        if ((this.func instanceof AbsTerm) && (!pos || pos.sub(this.pos).lengthSqr() < INFLUENCE)) {
            const body = this.func.body.replace(this.func.shr, this.arg);
            if (body)
                return body;
            return this.func.body;
        }
        if ((this.func instanceof NamedTerm) && (!pos || pos.sub(this.pos).lengthSqr() < INFLUENCE)) {
            this.func = this.func.body;
            return true;
        }
        return false;
    }
    replace(from, to) {
        const func = this.func.replace(from, to);
        if (func)
            this.func = func;
        const arg = this.arg.replace(from, to);
        if (arg)
            this.arg = arg;
        return null;
    }
}
// Kind of an end point. pointed to by ShareTerm that this term is tied to.
export class VarTerm extends Term {
    constructor(shr, pos = new Vec2(0, 0)) {
        super(pos);
        this.shr = shr;
    }
    getHeight() {
        return 1;
    }
    setOffset(level, levels) {
        var widths = [];
        var rem = (levels.get(this.shr) || 0) - level;
        for (var i = 0; i < rem; i++)
            widths.push([0, 0]);
        console.log("VAR", this.shr.label, widths);
        return widths;
    }
    drawTerm(parent, ctx, style) {
        if (parent) {
            const start = parent.pos;
            const end = this.pos;
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            ctx.arcTo(end.x, start.y, end.x, end.y - RADIUS, RADIUS);
            ctx.lineTo(end.x, end.y - RADIUS);
            ctx.strokeStyle = style.color;
            ctx.lineWidth = 6;
            ctx.stroke();
        }
        this.shr.drawTerm(this, ctx, style);
    }
    copy(shares) {
        let s = shares.get(this.shr) || this.shr;
        return new VarTerm(s, this.pos.copy());
    }
    replace(from, to) {
        if (this.shr === from) {
            const map = new Map();
            return to.copy(map);
        }
        return null;
    }
}
export class ShareTerm extends Term {
    constructor(label, pos = new Vec2(2, 2)) {
        super(pos);
        this.label = label;
    }
    getHeight() {
        return 1;
    }
    setOffset(level, levels) {
        console.log("SHARE", [[0, 0]]);
        return [[0, 0]];
    }
    drawTerm(parent, ctx, style) {
        if (parent) {
            const start = this.pos;
            const end = parent.pos;
            ctx.beginPath();
            ctx.moveTo(end.x, end.y - RADIUS);
            ctx.lineTo(end.x, start.y - RADIUS);
            ctx.strokeStyle = style.backgroundColor;
            ctx.lineWidth = 18;
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(start.x, start.y);
            if (parent instanceof VarTerm) {
                ctx.arcTo(end.x, start.y, end.x, end.y - RADIUS, RADIUS);
                ctx.lineTo(end.x, end.y - RADIUS);
            }
            else {
                ctx.arcTo(start.x, end.y, end.x, end.y, RADIUS);
                ctx.lineTo(end.x, end.y);
            }
            ctx.lineTo(end.x, end.y - RADIUS);
            ctx.strokeStyle = style.color;
            ctx.lineWidth = 6;
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.roundRect(this.pos.x - RADIUS, this.pos.y - RADIUS, RADIUS * 2, RADIUS * 2, RADIUS / 2);
        ctx.fillStyle = style.backgroundColor;
        ctx.lineWidth = 6;
        ctx.fill();
        ctx.strokeStyle = style.borderTopColor;
        ctx.stroke();
        ctx.beginPath();
        ctx.fillStyle = style.color;
        ctx.strokeStyle = style.color;
        ctx.lineWidth = 3;
        ctx.strokeText(this.label, this.pos.x, this.pos.y);
        ctx.fillText(this.label, this.pos.x, this.pos.y);
    }
    replace(from, to) {
        return null;
    }
}
export class NamedTerm extends Term {
    constructor(label, body, pos = new Vec2(2, 2)) {
        super(pos);
        this.label = label;
        this.body = body;
        this.widths = [0, 0];
        this.height = 0;
    }
    step(pos) {
        super.step(pos);
        this.body.step(pos);
    }
    setPos(pos) {
        super.setPos(pos);
        this.body.setPos(pos);
    }
    getHeight() {
        return this.body.getHeight() + 2;
    }
    setOffset(level, levels) {
        const body = this.body.setOffset(level + 1, levels);
        var lmin = Infinity;
        var rmax = -Infinity;
        for (var i = 0; i < body.length; i++) {
            lmin = Math.min(lmin, body[i][0]);
            rmax = Math.max(rmax, body[i][1]);
        }
        lmin -= EDGE;
        rmax += EDGE;
        this.widths = [lmin, rmax - lmin];
        this.height = (body.length + 1) * EDGE;
        var widths = [];
        for (var i = 0; i < body.length + 2; i++) {
            widths.push([lmin, rmax]);
        }
        this.body.offset.set(0, EDGE);
        console.log("NAMED", widths);
        return widths;
    }
    drawTerm(parent, ctx, style) {
        this.body.drawTerm(parent, ctx, style);
        ctx.beginPath();
        ctx.roundRect(this.pos.x + this.widths[0], this.pos.y, this.widths[1], this.height, RADIUS);
        ctx.strokeStyle = style.borderColor;
        ctx.lineWidth = 6;
        ctx.stroke();
        const width = ctx.measureText(this.label).width;
        ctx.beginPath();
        ctx.moveTo(this.pos.x + EDGE / 2, this.pos.y);
        ctx.lineTo(this.pos.x + EDGE + width, this.pos.y);
        ctx.strokeStyle = style.backgroundColor;
        ctx.lineWidth = 12;
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = style.borderTopColor;
        ctx.fillStyle = style.borderTopColor;
        ctx.lineWidth = 3;
        ctx.strokeText(this.label, this.pos.x + EDGE * 3 / 4 + width / 2, this.pos.y + 2);
        ctx.fillText(this.label, this.pos.x + EDGE * 3 / 4 + width / 2, this.pos.y + 2);
    }
    copy(shares) {
        const body = this.body.copy(shares);
        return new NamedTerm(this.label, body, this.pos.copy());
    }
    reduce(pos) {
        const body = this.body.reduce(pos);
        if (body === true)
            return true;
        if (body) {
            this.body = body;
            return true;
        }
        return false;
    }
}
export class Graph {
    constructor(canvas) {
        this.timer = null;
        this.canvas = canvas;
        this.root = null;
        this.tracking = false;
        this.target_zoom = 6;
        this.target_center = new Vec2(30, 30);
        this.dragging = false;
        this.drag_start = new Vec2(0, 0);
        this.drag_last = new Vec2(0, 0);
        const ctx = expect(this.canvas.getContext("2d"));
        ctx.setTransform(this.target_zoom, 0, 0, this.target_zoom, this.target_center.x, this.target_center.y);
        this.setStyle();
    }
    setStyle() {
        const ctx = expect(this.canvas.getContext("2d"));
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "40px 'TeX Gyre Adventor', sans-serif";
    }
    draw() {
        const styles = getComputedStyle(this.canvas);
        const ctx = expect(this.canvas.getContext("2d"));
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        ctx.restore();
        this.root?.drawTerm(null, ctx, styles);
    }
    start() {
        if (this.timer)
            return;
        this.timer = requestAnimationFrame(() => this.frame());
    }
    stop() {
        if (this.timer) {
            cancelAnimationFrame(this.timer);
            this.timer = null;
        }
    }
    step() {
        this.root?.step(new Vec2(0, 0));
        if (this.tracking) {
            const ctx = expect(this.canvas.getContext("2d"));
            const m = ctx.getTransform();
            const newZoom = m.a + (this.target_zoom - m.a) * SPEED;
            const cx = (this.canvas.width / 2 - m.e) / m.a;
            const cy = (this.canvas.height / 2 - m.f) / m.a;
            const newCx = cx + (this.target_center.x - cx) * SPEED;
            const newCy = cy + (this.target_center.y - cy) * SPEED;
            ctx.setTransform(newZoom, 0, 0, newZoom, this.canvas.width / 2 - newCx * newZoom, this.canvas.height / 2 - newCy * newZoom);
        }
    }
    setPos() {
        this.root?.setPos(new Vec2(0, 0));
        if (this.tracking) {
            const ctx = expect(this.canvas.getContext("2d"));
            const newZoom = this.target_zoom;
            const newCx = this.target_center.x;
            const newCy = this.target_center.y;
            ctx.setTransform(newZoom, 0, 0, newZoom, this.canvas.width / 2 - newCx * newZoom, this.canvas.height / 2 - newCy * newZoom);
        }
    }
    setOffset() {
        const levels = new Map();
        if (this.root) {
            this.root.offset.set(0, 0);
            return this.root.setOffset(0, levels);
        }
        return [];
    }
    bounds() {
        const top = -RADIUS * 2;
        const bottom = ((this.root?.getHeight() || 0) - 1) * EDGE;
        const widths = this.setOffset();
        var left = Infinity, right = -Infinity;
        for (var i = 0; i < widths.length; i++) {
            left = Math.min(left, widths[i][0]);
            right = Math.max(right, widths[i][1]);
        }
        left -= RADIUS * 2;
        right += RADIUS * 2;
        return [left, top, right - left, bottom - top];
    }
    reduce(pos) {
        const root = this.root?.reduce(pos) || null;
        if (root instanceof Term) {
            this.root = root;
        }
        if (root) {
            this.setOffset();
            this.fitBounds();
            return true;
        }
        return false;
    }
    frame() {
        this.timer = null;
        this.draw();
        this.step();
        this.start();
    }
    fitBounds() {
        const ctx = expect(this.canvas.getContext("2d"));
        const bounds = this.bounds();
        const zoom = Math.min(this.canvas.width / bounds[2], this.canvas.height / bounds[3]);
        const center_x = bounds[0] + bounds[2] / 2;
        const center_y = bounds[1] + bounds[3] / 2;
        this.target_center.set(center_x, center_y);
        this.target_zoom = zoom;
    }
    pageToCanvas(e) {
        const rect = this.canvas.getBoundingClientRect();
        const sx = this.canvas.width / rect.width;
        const sy = this.canvas.height / rect.height;
        const x = (e.clientX - rect.left) * sx;
        const y = (e.clientY - rect.top) * sy;
        return new Vec2(x, y);
    }
    canvasToWorld(p) {
        const ctx = expect(this.canvas.getContext("2d"));
        const w = ctx.getTransform().inverse().transformPoint(new DOMPoint(p.x, p.y));
        return new Vec2(w.x, w.y);
    }
}
