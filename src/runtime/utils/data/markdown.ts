import { useEditorStore } from "../../store/editor";
import { _createCodeBlockData, _createDividerBlockData, _createHeadingBlockData, _createImageBlockData, _createListBlockChildData, _createListBlockData, _createTextBlockData } from "./block";
import { _highlightCode } from "../plugin";
import type { DEBlockData, DEHeadingElementLevel, DEListBlock, DEListElementName, DEInlineSegment, DELinkSyntax } from "../../type.d.mts";

const FENCE_REG = /^([ \t]*)(`{3,}(?=[^`]*$)|~{3,})(.*)$/;
const DIVIDER_REG = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const LIST_REG = /^([ \t]*)([-+*]|\d{1,3}\.)[ \t]+(.*)$/;
const HEADING_REG = /^ {0,3}(#{1,6})[ \t]+(.*)$/;

const LANGUAGE_ALIASES: { [key: string]: string } = {
    js: "javascript",
    ts: "typescript",
    sh: "shellscript",
    shell: "shellscript",
    bash: "shellscript",
    zsh: "shellscript",
    py: "python",
    xml: "html",
    yml: "yaml",
    cs: "csharp",
};

// 붙여넣은 텍스트를 줄 단위로 분리
export function _splitMarkdownLines(text: string): string[] {
    return text
        .replace(/\r\n?/g, "\n")
        .replace(/\n+$/, "")
        .split("\n");
}

// 마크다운 -> 에디터 데이터
export async function _convertMarkdownToEditor(textDataList: string[]): Promise<DEBlockData[]> {
    const lines = _splitMarkdownLines(textDataList.join("\n"));
    const blockList: DEBlockData[] = [];
    let lineIndex: number = 0;

    while (lineIndex < lines.length) {
        const line = lines[lineIndex]!;

        // 1. 코드 블록
        const fenceMatch = line.match(FENCE_REG);

        if (fenceMatch !== null) {
            lineIndex = convertCodeBlock(lines, lineIndex, fenceMatch, blockList);
            continue;
        }

        // 2. 구분선 (리스트보다 먼저 검사해야 "- - -"가 리스트가 되지 않는다)
        if (DIVIDER_REG.test(line) === true) {
            blockList.push(_createDividerBlockData());
            lineIndex += 1;
            continue;
        }

        // 3. 리스트
        if (LIST_REG.test(line) === true) {
            lineIndex = convertList(lines, lineIndex, blockList);
            continue;
        }

        lineIndex += 1;

        // 4. 헤딩 (4~6단계는 3단계로 처리)
        const headingMatch = line.match(HEADING_REG);

        if (headingMatch !== null) {
            const level = Math.min(headingMatch[1]!.length, 3) as DEHeadingElementLevel;
            const textContent = headingMatch[2]!.replace(/[ \t]+#+[ \t]*$/, "").trim();

            blockList.push(_createHeadingBlockData(level, convertInline(textContent)));
            continue;
        }

        // 5. 이미지
        const image = line.startsWith("![") === true ? readLink(line, 1) : null;

        if (image !== null && image.url !== "") {
            // 캡션은 v-html로 출력되므로 반드시 이스케이프한다.
            const caption = escapeHTML(removeBackslash(image.label || image.title));
            const afterText = line.slice(image.end).trim();

            blockList.push(_createImageBlockData(image.url, caption, false));

            if (afterText !== "") {
                blockList.push(_createTextBlockData(convertInline(afterText)));
            }

            continue;
        }

        // 6. 텍스트
        blockList.push(_createTextBlockData(convertInline(line)));
    }

    return blockList;
}

// 코드 블록 변환. 다음에 처리할 줄 번호를 반환한다.
function convertCodeBlock(lines: string[], startIndex: number, fenceMatch: RegExpMatchArray, blockList: DEBlockData[]): number {
    const editorStore = useEditorStore();
    const indentLength = fenceMatch[1]!.length;
    const fence = fenceMatch[2]!;
    const rawLanguage = (fenceMatch[3]!.trim().split(/[\s{]/)[0] || "").toLowerCase();
    const mappedLanguage = LANGUAGE_ALIASES[rawLanguage] || rawLanguage;
    const language = Object.prototype.hasOwnProperty.call(editorStore.codeBlockLanguageList, mappedLanguage) === true ? mappedLanguage : "text";
    // 닫는 줄은 여는 줄과 같은 문자로 같은 길이 이상이며 다른 내용이 없어야 한다.
    const closeReg = new RegExp(`^[ \\t]*${fence[0]}{${fence.length},}[ \\t]*$`);
    const codeLines: string[] = [];
    let lineIndex = startIndex + 1;

    while (lineIndex < lines.length && closeReg.test(lines[lineIndex]!) === false) {
        const codeLine = lines[lineIndex]!;
        const removeLength = Math.min(indentLength, codeLine.length - codeLine.trimStart().length);

        codeLines.push(codeLine.slice(removeLength));
        lineIndex += 1;
    }

    const code = codeLines.join("\n").replace(/^\n+|\n+$/g, "");

    blockList.push(_createCodeBlockData(language, _highlightCode(code, language)));

    return lineIndex + 1;
}

// 리스트 변환. 다음에 처리할 줄 번호를 반환한다.
function convertList(lines: string[], startIndex: number, blockList: DEBlockData[]): number {
    let listData: DEListBlock | null = null;
    let indentStack: number[] = [];
    let previousDepth: number = 0;
    let lineIndex = startIndex;

    while (lineIndex < lines.length) {
        let nextIndex = lineIndex;

        // 항목 사이의 빈 줄은 건너뛴다.
        while (nextIndex < lines.length && lines[nextIndex]!.trim() === "") {
            nextIndex += 1;
        }

        const line = lines[nextIndex];

        if (line === undefined || DIVIDER_REG.test(line) === true) {
            break;
        }

        const match = line.match(LIST_REG);

        if (match === null) {
            break;
        }

        const indent = match[1]!.replaceAll("\t", "    ").length;
        const element: DEListElementName = /\d/.test(match[2]!) === true ? "ol" : "ul";
        const stack = [...indentStack];

        while (stack.length > 0 && indent < stack[stack.length - 1]!) {
            stack.pop();
        }

        // 2칸 이상 더 들여쓴 경우에만 하위 항목으로 본다.
        if (stack.length === 0 || indent > stack[stack.length - 1]! + 1) {
            stack.push(indent);
        }

        const depth = listData === null ? 0 : Math.min(stack.length - 1, previousDepth + 1, 5);
        const child = _createListBlockChildData(convertInline(match[3]!), depth);

        if (listData === null) {
            listData = _createListBlockData(element, [child]);
        } else if (depth === 0 && listData.element !== element) {
            // 최상위 항목의 종류가 바뀌면 새 리스트
            break;
        } else {
            listData.child.push(child);
        }

        indentStack = stack;
        previousDepth = depth;
        lineIndex = nextIndex + 1;
    }

    if (listData !== null) {
        blockList.push(listData);
    }

    return lineIndex;
}

// 마크다운 텍스트 -> 에디터 스타일 텍스트 (태그가 중첩되지 않는 평면 구조)
function convertInline(text: string): string {
    const editorStore = useEditorStore();
    const segments: DEInlineSegment[] = [];
    const target = editorStore.option.anchorTagTarget;
    const targetAttribute = target !== "" ? ` target="${escapeAttribute(target)}"` : "";

    parseInline(text, [], null, segments);

    return segments
        .map((segment) => {
            const content = escapeHTML(segment.text);
            const className = segment.classList.join(" ");

            if (segment.href !== null) {
                return `<a class="${["de-link", ...segment.classList].join(" ")}" href="${escapeAttribute(segment.href)}"${targetAttribute}>${content}</a>`;
            }

            return className === "" ? content : `<span class="${className}">${content}</span>`;
        })
        .join("");
}

function parseInline(text: string, classList: string[], href: string | null, segments: DEInlineSegment[]): void {
    let plainText: string = "";
    let index: number = 0;

    while (index < text.length) {
        const char = text[index]!;

        // 역슬래시 이스케이프
        if (char === "\\" && isPunctuation(text[index + 1]) === true) {
            plainText += text[index + 1];
            index += 2;
            continue;
        }

        // 인라인 코드: 내부 기호는 해석하지 않는다.
        if (char === "`") {
            const length = getRunLength(text, index);
            const closeIndex = findCodeClose(text, index + length, length);

            if (closeIndex === -1) {
                plainText += text.slice(index, index + length);
                index += length;
            } else {
                flush();
                pushSegment(segments, text.slice(index + length, closeIndex), addClass(classList, "de-code"), href);
                index = closeIndex + length;
            }

            continue;
        }

        // 링크
        if (char === "[" && href === null) {
            const link = readLink(text, index);

            if (link !== null && isSafeURL(link.url) === true) {
                flush();
                parseInline(link.label, classList, link.url, segments);
                index = link.end;
                continue;
            }
        }

        // 굵게, 기울임, 취소선
        if (char === "*" || char === "_" || char === "~") {
            const length = getRunLength(text, index);
            const closeIndex = canOpen(text, index, length) === true ? findEmphasisClose(text, index, length) : -1;

            if (closeIndex === -1) {
                plainText += text.slice(index, index + length);
                index += length;
            } else {
                let nextClassList = classList;

                if (char === "~") {
                    nextClassList = addClass(nextClassList, "de-strikethrough");
                } else {
                    if (length >= 2) {
                        nextClassList = addClass(nextClassList, "de-bold");
                    }

                    if (length !== 2) {
                        nextClassList = addClass(nextClassList, "de-italic");
                    }
                }

                flush();
                parseInline(text.slice(index + length, closeIndex), nextClassList, href, segments);
                index = closeIndex + length;
            }

            continue;
        }

        plainText += char;
        index += 1;
    }

    flush();

    function flush(): void {
        pushSegment(segments, plainText, classList, href);
        plainText = "";
    }
}

function pushSegment(segments: DEInlineSegment[], text: string, classList: string[], href: string | null): void {
    if (text === "") {
        return;
    }

    const previous = segments[segments.length - 1];

    if (previous !== undefined && previous.href === href && previous.classList.join(" ") === classList.join(" ")) {
        previous.text += text;
    } else {
        segments.push({ text, classList, href });
    }
}

function addClass(classList: string[], className: string): string[] {
    return classList.includes(className) === true ? classList : [...classList, className];
}

function getRunLength(text: string, index: number): number {
    let length = 1;

    while (text[index + length] === text[index]) {
        length += 1;
    }

    return length;
}

function canOpen(text: string, index: number, length: number): boolean {
    const char = text[index]!;
    const next = text[index + length];

    if (length > 3 || (char === "~" && length !== 2) || next === undefined || /\s/.test(next) === true) {
        return false;
    }

    // snake_case 보호. 한글 조사가 붙는 경우는 허용해야 하므로 영문/숫자만 검사한다.
    return !(char === "_" && /[A-Za-z0-9]/.test(text[index - 1] || "") === true);
}

function findEmphasisClose(text: string, openIndex: number, length: number): number {
    const char = text[openIndex]!;
    let index = openIndex + length;

    while (index < text.length) {
        const current = text[index]!;

        if (current === "\\") {
            index += 2;
            continue;
        }

        // 코드와 링크 주소 안의 기호는 닫는 기호로 보지 않는다.
        if (current === "`") {
            const codeLength = getRunLength(text, index);
            const codeClose = findCodeClose(text, index + codeLength, codeLength);

            index = codeClose === -1 ? index + codeLength : codeClose + codeLength;
            continue;
        }

        if (current === "[") {
            const link = readLink(text, index);

            if (link !== null) {
                index = link.end;
                continue;
            }
        }

        if (current === char) {
            const runLength = getRunLength(text, index);
            const isSameLength = runLength === length || (runLength === 3 && char !== "~");
            const hasSpaceBefore = /\s/.test(text[index - 1]!) === true;
            const isInWord = char === "_" && /[A-Za-z0-9]/.test(text[index + runLength] || "") === true;

            if (isSameLength === true && hasSpaceBefore === false && isInWord === false) {
                return index + runLength - length;
            }

            index += runLength;
            continue;
        }

        index += 1;
    }

    return -1;
}

function findCodeClose(text: string, startIndex: number, length: number): number {
    let index = text.indexOf("`", startIndex);

    while (index !== -1) {
        const runLength = getRunLength(text, index);

        if (runLength === length) {
            return index;
        }

        index = text.indexOf("`", index + runLength);
    }

    return -1;
}

// index 위치의 "["부터 [label](url "title") 구문을 읽는다. 괄호 중첩을 허용한다.
function readLink(text: string, index: number): DELinkSyntax | null {
    const labelEnd = findPair(text, index, "[", "]");

    if (labelEnd === -1 || text[labelEnd + 1] !== "(") {
        return null;
    }

    const urlEnd = findPair(text, labelEnd + 1, "(", ")");

    if (urlEnd === -1) {
        return null;
    }

    const inside = text.slice(labelEnd + 2, urlEnd).trim();
    const match = inside.match(/^(\S*)(?:\s+(.*))?$/);
    const url = removeBackslash((match?.[1] || "").replace(/^<(.*)>$/, "$1"));
    const title = (match?.[2] || "").replace(/^["'(]|["')]$/g, "").trim();

    return { label: text.slice(index + 1, labelEnd), url: url, title: title, end: urlEnd + 1 };
}

function findPair(text: string, openIndex: number, open: string, close: string): number {
    let level = 0;

    for (let i = openIndex; i < text.length; i += 1) {
        if (text[i] === "\\") {
            i += 1;
        } else if (text[i] === open) {
            level += 1;
        } else if (text[i] === close) {
            level -= 1;

            if (level === 0) {
                return i;
            }
        }
    }

    return -1;
}

// 상대 주소와 http, https, mailto, tel만 허용
function isSafeURL(url: string): boolean {
    const scheme = url.replace(/[\u0000-\u0020]/g, "").match(/^([a-z][a-z0-9+.-]*):/i);

    return url !== "" && (scheme === null || ["http", "https", "mailto", "tel"].includes(scheme[1]!.toLowerCase()) === true);
}

function isPunctuation(char: string | undefined): boolean {
    return char !== undefined && /[!-/:-@[-`{-~]/.test(char) === true;
}

function removeBackslash(text: string): string {
    return text.replace(/\\([!-/:-@[-`{-~])/g, "$1");
}

function escapeHTML(text: string): string {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeAttribute(text: string): string {
    return escapeHTML(text).replaceAll('"', "&quot;");
}
