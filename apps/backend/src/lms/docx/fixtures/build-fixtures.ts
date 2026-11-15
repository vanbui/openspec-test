import { buildDocx, type DocxBlockSpec, type DocxMediaSpec, type DocxRunSpec, type DocxTableSpec, } from '../docx-writer';
const PNG_BYTES = Buffer.from('89504e470d0a1a0a', 'hex');
function paragraphBlock(runs: DocxRunSpec[]): DocxBlockSpec {
    return { kind: 'paragraph', paragraph: { runs } };
}
function textBlock(text: string): DocxBlockSpec {
    return paragraphBlock([{ kind: 'text', text }]);
}
function headerBlocks(title = 'Fixture Test', minutes = 10): DocxBlockSpec[] {
    return [textBlock(`Test title: ${title}`), textBlock(`Duration (min): ${minutes}`)];
}
export function buildWingdingsCheckboxDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Which shape has four equal sides?'),
            paragraphBlock([
                { kind: 'sym', font: 'Wingdings', charCode: 0xf0fe },
                { kind: 'text', text: ' Square' },
            ]),
            paragraphBlock([
                { kind: 'sym', font: 'Wingdings', charCode: 0xf0a8 },
                { kind: 'text', text: ' Circle' },
            ]),
        ],
    });
}
export function buildBoldMarkedDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Which city is the capital of France?'),
            paragraphBlock([{ kind: 'text', text: 'Paris', bold: true }]),
            textBlock('Berlin'),
            textBlock('Madrid'),
        ],
    });
}
export function buildAsciiCheckboxDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Solve: 2 + 2 = ?'),
            textBlock('[x] 4'),
            textBlock('[ ] 5'),
        ],
    });
}
export function buildNoCorrectAnswerDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Which planet is closest to the sun?'),
            textBlock('☐ Venus'),
            textBlock('☐ Mercury'),
            textBlock('☐ Earth'),
        ],
    });
}
export function buildPassageWithoutQuestionsDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【PASSAGE】'),
            textBlock('A short passage nobody asks a question about.'),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('An unrelated standalone question?'),
            textBlock('☑ Yes'),
            textBlock('☐ No'),
        ],
    });
}
export function buildUnknownKnowledgePointDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('What is the boiling point of water at sea level, in Celsius?'),
            textBlock('☑ 100'),
            textBlock('☐ 90'),
            textBlock('KP: Nonexistent Thermodynamics Concept'),
        ],
    });
}
export function buildMissingHeaderDocx(): Buffer {
    return buildDocx({
        blocks: [
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('A question with no header above it.'),
            textBlock('☑ Correct'),
            textBlock('☐ Wrong'),
        ],
    });
}
export function buildOrphanQuestionDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【PQUESTION】 single · 1 pt'),
            textBlock('A 【PQUESTION】 block with no passage open.'),
            textBlock('☑ Correct'),
            textBlock('☐ Wrong'),
        ],
    });
}
export function buildEmptyOptionsDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('An option marker with nothing after it.'),
            textBlock('☑'),
            textBlock('☐ Something'),
        ],
    });
}
export function buildTableOptionsDocx(): Buffer {
    const table: DocxTableSpec = {
        rows: [
            [[{ runs: [{ kind: 'text', text: '☑ Correct in a table' }] }]],
            [[{ runs: [{ kind: 'text', text: '☐ Wrong in a table' }] }]],
        ],
    };
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Which option below is correct?'),
            { kind: 'table', table },
        ],
    });
}
export function buildMultiParagraphOptionDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Which of the following is a prime number?'),
            textBlock('☑ 7'),
            textBlock('(a positive number divisible only by itself and one)'),
            textBlock('☐ 8'),
        ],
    });
}
export function buildFormulaDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            paragraphBlock([
                { kind: 'text', text: 'Solve ' },
                { kind: 'omml', xml: '<m:r><m:t>x+1=2</m:t></m:r>' },
                { kind: 'text', text: ' for x, given ' },
            ]),
            paragraphBlock([{ kind: 'omml', xml: '<m:r><m:t>x=1</m:t></m:r>', display: true }]),
            textBlock('☑ x = 1'),
            textBlock('☐ x = 2'),
        ],
    });
}
export function buildInlineImageDocx(): Buffer {
    const media: DocxMediaSpec[] = [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }];
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            paragraphBlock([
                { kind: 'text', text: 'What shape is shown? ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☑ Square'),
            textBlock('☐ Circle'),
        ],
        media,
    });
}
export function buildRepeatedImageDocx(): Buffer {
    const media: DocxMediaSpec[] = [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }];
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            paragraphBlock([
                { kind: 'text', text: 'Compare ' },
                { kind: 'image', relationshipId: 'rId10' },
                { kind: 'text', text: ' with ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☑ They are identical'),
            textBlock('☐ They differ'),
        ],
        media,
    });
}
export function buildOptionImageDocx(): Buffer {
    const media: DocxMediaSpec[] = [{ relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES }];
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Which shape is correct?'),
            paragraphBlock([
                { kind: 'text', text: '☑ ' },
                { kind: 'image', relationshipId: 'rId10' },
            ]),
            textBlock('☐ Circle'),
        ],
        media,
    });
}
export function buildMultiImageOptionDocx(): Buffer {
    const media: DocxMediaSpec[] = [
        { relationshipId: 'rId10', target: 'media/image1.png', data: PNG_BYTES },
        { relationshipId: 'rId11', target: 'media/image2.png', data: PNG_BYTES },
        { relationshipId: 'rId12', target: 'media/image3.png', data: PNG_BYTES },
    ];
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            paragraphBlock([
                { kind: 'text', text: 'Body image ' },
                { kind: 'image', relationshipId: 'rId12' },
            ]),
            paragraphBlock([
                { kind: 'text', text: '☑ ' },
                { kind: 'image', relationshipId: 'rId10' },
                { kind: 'text', text: ' and ' },
                { kind: 'image', relationshipId: 'rId11' },
            ]),
            textBlock('☐ Circle'),
        ],
        media,
    });
}
export function buildConflictingMarkingDocx(): Buffer {
    return buildDocx({
        blocks: [
            ...headerBlocks(),
            textBlock('【QUESTION】 single · 1 pt'),
            textBlock('Which city is the capital of Australia?'),
            textBlock('☑ Sydney'),
            textBlock('[x] Canberra'),
        ],
    });
}
