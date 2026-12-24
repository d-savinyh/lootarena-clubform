#!/usr/bin/env node
/**
 * Ширины знаков в своих шрифтах «Плитки»: у шрифта с контурами CFF (.otf и .woff2 из него) ширина знака записана дважды —
 * в таблице hmtx и в самом контуре. Mac и iPhone берут hmtx, Windows (DirectWrite) и часть Android — контур.
 *
 * ЗАЧЕМ: до 24.12.2026 сборщик шрифта писал в контур 0. На Mac всё выглядело правильно, а на Windows «12:36» было шириной
 * 0 px — все цифры в одной точке. Ту же поломку по отдельности ловили в приложении (16.11), на сайте (13.12) и в форме (18.12).
 * Глазами на Mac её не видно, поэтому сверяем сами числа.
 *
 *     node scripts/brand/check-font-widths.mjs <папка> [<папка>…]
 *
 * Сама запускается из scripts/brand/build.mjs --check (check:tokens, check:brand), а в форме — из npm run build.
 *
 * Без зависимостей (woff2 распаковывает zlib из Node): скрипт один и тот же в ЕРП, приложении, форме, на сайте и в панели.
 * Шрифты TrueType (таблица glyf) пропускает: там ширина одна. Починка — пересобрать шрифт (design/brand/fonts/README.md в ЕРП).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SKIP_DIRS = new Set(['node_modules', '.git']);
/** Отклонённые пробы шрифта: людям не уходят, лежат для истории. */
const DRAFTS = path.join('design', 'brand', 'fonts', 'drafts');

/** Известные теги woff2 по порядку спецификации (§5.2): в каталоге вместо четырёх букв лежит номер. */
const WOFF2_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ',
    'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC',
    'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat',
    'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function woff2Tables(buf) {
    const count = buf.readUInt16BE(12);
    const packed = buf.readUInt32BE(20);
    let at = 48;
    const base128 = () => {
        let value = 0;
        for (let i = 0; i < 5; i++) {
            const byte = buf[at++];
            value = value * 128 + (byte & 0x7f);
            if (!(byte & 0x80)) return value;
        }
        throw new Error('каталог woff2 повреждён');
    };
    const dir = [];
    for (let i = 0; i < count; i++) {
        const flags = buf[at++];
        let tag = WOFF2_TAGS[flags & 0x3f];
        if ((flags & 0x3f) === 0x3f) { tag = buf.toString('latin1', at, at + 4); at += 4; }
        const version = flags >> 6;
        const size = base128();
        // У glyf/loca «преобразована» — это версия 0, у остальных таблиц — любая, кроме 0.
        const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
        dir.push({ tag, length: transformed ? base128() : size });
    }
    const data = zlib.brotliDecompressSync(buf.subarray(at, at + packed));
    const tables = {};
    let offset = 0;
    for (const { tag, length } of dir) { tables[tag] = data.subarray(offset, offset + length); offset += length; }
    return tables;
}

function readTables(buf) {
    const magic = buf.toString('latin1', 0, 4);
    if (magic === 'wOF2') return woff2Tables(buf);
    const woff = magic === 'wOFF';
    const tables = {};
    for (let i = 0; i < buf.readUInt16BE(woff ? 12 : 4); i++) {
        const at = woff ? 44 + i * 20 : 12 + i * 16;
        const tag = buf.toString('latin1', at, at + 4);
        const offset = buf.readUInt32BE(at + (woff ? 4 : 8));
        const stored = buf.readUInt32BE(at + (woff ? 8 : 12));
        const raw = buf.subarray(offset, offset + stored);
        tables[tag] = woff && stored < buf.readUInt32BE(at + 12) ? zlib.inflateSync(raw) : raw;
    }
    return tables;
}

/** INDEX из CFF: список кусков и место, где он кончается. */
function cffIndex(buf, at) {
    const count = buf.readUInt16BE(at);
    if (!count) return { items: [], end: at + 2 };
    const size = buf[at + 2];
    const offset = (i) => buf.readUIntBE(at + 3 + i * size, size);
    const base = at + 2 + (count + 1) * size;
    const items = [];
    for (let i = 0; i < count; i++) items.push(buf.subarray(base + offset(i), base + offset(i + 1)));
    return { items, end: base + offset(count) };
}

function cffDict(buf) {
    const dict = {};
    let stack = [];
    for (let i = 0; i < buf.length;) {
        const b = buf[i++];
        if (b <= 21) {
            dict[b === 12 ? `12.${buf[i++]}` : b] = stack;
            stack = [];
        } else if (b === 28) { stack.push(buf.readInt16BE(i)); i += 2; }
        else if (b === 29) { stack.push(buf.readInt32BE(i)); i += 4; }
        else if (b === 30) {
            let text = '';
            for (let done = false; !done;) {
                if (i >= buf.length) throw new Error('таблица CFF повреждена');
                const byte = buf[i++];
                for (const nibble of [byte >> 4, byte & 15]) {
                    if (nibble === 15) { done = true; break; }
                    text += ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '.', 'E', 'E-', '', '-'][nibble];
                }
            }
            stack.push(Number(text));
        } else if (b <= 246) stack.push(b - 139);
        else if (b <= 250) stack.push((b - 247) * 256 + buf[i++] + 108);
        else stack.push(-(b - 251) * 256 - buf[i++] - 108);
    }
    return dict;
}

/** Сколько чисел нужно первому оператору контура; лишнее число перед ними — ширина. У штриховых операторов чисел — чётное число. */
const NEEDS = { 4: 1, 22: 1, 21: 2 };
const STEMS = new Set([1, 3, 18, 23, 19, 20]);

/** Ширина, записанная в контуре, или null — «не записана» (тогда действует defaultWidthX). */
function charstringWidth(code, local, global) {
    const stack = [];
    const bias = (subrs) => (subrs.length < 1240 ? 107 : subrs.length < 33900 ? 1131 : 32768);
    /** undefined — оператор ещё не встретился, идём дальше. */
    const run = (buf, depth) => {
        if (!buf || depth > 10) throw new Error('подпрограмма контура не найдена');
        for (let i = 0; i < buf.length;) {
            const b = buf[i++];
            if (b === 28) { stack.push(buf.readInt16BE(i)); i += 2; }
            else if (b === 255) { stack.push(buf.readInt32BE(i) / 65536); i += 4; }
            else if (b >= 251) stack.push(-(b - 251) * 256 - buf[i++] - 108);
            else if (b >= 247) stack.push((b - 247) * 256 + buf[i++] + 108);
            else if (b >= 32) stack.push(b - 139);
            else if (b === 10 || b === 29) {
                const subrs = b === 10 ? local : global;
                const found = run(subrs[stack.pop() + bias(subrs)], depth + 1);
                if (found !== undefined) return found;
            } else if (b === 11) return undefined;
            else if (STEMS.has(b)) return stack.length % 2 ? stack[0] : null;
            else if (b in NEEDS) return stack.length > NEEDS[b] ? stack[0] : null;
            else if (b === 14) return stack.length === 1 || stack.length === 5 ? stack[0] : null;
            else throw new Error(`оператор контура ${b} до первой точки — проверка такой не умеет`);
        }
        return undefined;
    };
    return run(code, 0) ?? null;
}

/** Знаки, у которых ширина в контуре не равна hmtx. null — шрифт TrueType, сверять нечего. */
export function widthMismatches(file) {
    const tables = readTables(fs.readFileSync(file));
    const cff = tables['CFF '];
    if (!cff) return null;
    const names = cffIndex(cff, cff[2]);
    const tops = cffIndex(cff, names.end);
    const strings = cffIndex(cff, tops.end);
    const global = cffIndex(cff, strings.end).items;
    const top = cffDict(tops.items[0]);
    if (top['12.30']) throw new Error('шрифт формата CID, проверка его не умеет');
    const [privSize, privAt] = top[18];
    const priv = cffDict(cff.subarray(privAt, privAt + privSize));
    const local = priv[19] ? cffIndex(cff, privAt + priv[19][0]).items : [];
    const nominal = priv[21]?.[0] ?? 0;
    const fallback = priv[20]?.[0] ?? 0;
    const metrics = tables.hhea.readUInt16BE(34);
    const out = [];
    const glyphs = cffIndex(cff, top[17][0]).items;
    if (glyphs.length !== tables.maxp.readUInt16BE(4)) throw new Error('число контуров не равно числу знаков, файл повреждён');
    glyphs.forEach((code, i) => {
        const hmtx = tables.hmtx.readUInt16BE(Math.min(i, metrics - 1) * 4);
        const own = charstringWidth(code, local, global);
        const width = own === null ? fallback : nominal + own;
        if (Math.abs(width - hmtx) >= 1) out.push({ glyph: i, width, hmtx });
    });
    return { total: glyphs.length, out };
}

function fontsIn(dir) {
    return fs.readdirSync(dir).flatMap((name) => {
        const full = path.join(dir, name);
        // statSync, а не dirent: папка-ссылка — тоже папка, и шрифт за ней уходит людям.
        if (fs.statSync(full, { throwIfNoEntry: false })?.isDirectory()) {
            return SKIP_DIRS.has(name) || full.endsWith(DRAFTS) ? [] : fontsIn(full);
        }
        return /\.(woff2?|otf|ttf)$/i.test(name) ? [full] : [];
    });
}

/** Проверить все шрифты в папках (пути от корня репозитория). Пишет итог в консоль, возвращает true, если всё сошлось. */
export function checkFontWidths(roots, base = ROOT) {
    const problems = [];
    let checked = 0;
    let overlap = false;
    for (const root of roots) {
        let files;
        try { files = fontsIn(path.resolve(base, root)); } catch {
            problems.push(`${root}: такой папки нет — поправь список папок в вызове проверки`);
            continue;
        }
        let found = 0;
        for (const file of files) {
            const name = path.relative(base, file);
            let result;
            try { result = widthMismatches(file); } catch (error) {
                problems.push(`${name}: не разобрать — ${error.message}`);
                found++;
                continue;
            }
            if (!result) continue;
            found++;
            checked++;
            if (!result.out.length) continue;
            overlap = true;
            const sample = result.out.slice(0, 3).map((g) => `№${g.glyph}: в контуре ${g.width}, в hmtx ${g.hmtx}`).join('; ');
            problems.push(`${name}: у ${result.out.length} из ${result.total} знаков ширина в контуре не та (${sample})`);
        }
        // Считаем по каждой папке: шрифт переехал или стал TrueType — зелёное значило бы, что проверка его больше не видит.
        if (!found) problems.push(`${root}: шрифтов с контурами CFF нет — поправь список папок в вызове проверки`);
    }
    for (const line of problems) console.error(`✗ ${line}`);
    if (overlap) console.error('На Windows такие знаки ложатся друг на друга, на Mac этого не видно. Пересобрать шрифт: design/brand/fonts/README.md в репозитории ЕРП.');
    if (problems.length) return false;
    console.log(`Ширины знаков: проверено шрифтов — ${checked}, контур и hmtx совпадают`);
    return true;
}

// realpath: Node раскрывает ссылки в import.meta.url, а в argv — нет; без него запуск через папку-ссылку молча ничего не проверял.
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const roots = process.argv.slice(2);
    if (!roots.length) {
        console.error('Укажи папки со шрифтами: node scripts/brand/check-font-widths.mjs public design/brand/fonts');
        process.exit(2);
    }
    process.exit(checkFontWidths(roots, process.cwd()) ? 0 : 1);
}
