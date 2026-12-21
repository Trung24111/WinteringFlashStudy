import path from 'path';
import mammoth from 'mammoth';
import { AppError } from '../middlewares/errorHandler.js';

export const SAMPLE_EXAM_TXT = `Câu 1: Thủ đô của Việt Nam là thành phố nào?
*A. Hà Nội
B. TP. Hồ Chí Minh
C. Đà Nẵng
D. Huế
Lời giải: Hà Nội là thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam.

Câu 2: Kết quả của phép tính 2^5 bằng bao nhiêu?
A. 16
*B. 32
C. 64
D. 25
Lời giải: 2^5 = 2 x 2 x 2 x 2 x 2 = 32.

Câu 3: Ngôn ngữ nào sau đây chạy trực tiếp trên trình duyệt web?
A. Python
B. Java
C. JavaScript
D. C++

Câu 4: Trong HTTP, mã trạng thái 404 có ý nghĩa gì?
A. Thành công
B. Chưa xác thực
C. Bị cấm truy cập
D. Không tìm thấy tài nguyên

ĐÁP ÁN:
1A 2B 3C 4D
`;

function parseAnswerKeyBlock(text) {
  const answerMap = new Map();
  const keyMatch = text.match(/(?:^|\n)\s*(?:ĐÁP\s*ÁN|DAP\s*AN|BẢNG\s*ĐÁP\s*ÁN)\s*:?\s*([\s\S]*)$/i);
  if (!keyMatch) {
    return { cleanedText: text, answerMap };
  }

  const block = keyMatch[1];
  const pairRegex = /(\d+)\s*[.:\-)]?\s*([A-D])\b/gi;
  let match;
  while ((match = pairRegex.exec(block)) !== null) {
    const num = Number(match[1]);
    const opt = match[2].toUpperCase();
    if (num > 0) answerMap.set(num, opt);
  }

  const cleanedText = text.slice(0, keyMatch.index).trim();
  return { cleanedText, answerMap };
}

export async function parseQuestionsFromFile(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  let rawText = '';

  if (ext === '.docx') {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    rawText = result.value || '';
  } else if (ext === '.txt') {
    rawText = file.buffer.toString('utf8');
  } else {
    throw new AppError(400, 'Định dạng tệp không được hỗ trợ. Chỉ nhận .docx hoặc .txt.');
  }

  // Chuẩn hóa xuống dòng
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    throw new AppError(400, 'Tệp không có nội dung văn bản để tách câu hỏi.');
  }

  const { cleanedText, answerMap } = parseAnswerKeyBlock(normalized);

  // Tách theo "Câu 1:", "Câu 1.", "Bài 1:", "Question 1."
  const questionStartRegex = /(?:^|\n)\s*(?:Câu|Bài|Question)\s+(\d+)\s*[:.)\-]\s*/gi;
  const starts = [];
  let m;
  while ((m = questionStartRegex.exec(cleanedText)) !== null) {
    starts.push({
      number: Number(m[1]),
      startIdx: m.index,
      contentStartIdx: m.index + m[0].length,
    });
  }

  if (starts.length === 0) {
    throw new AppError(
      400,
      'Không nhận diện được câu hỏi nào. Hãy đảm bảo mỗi câu bắt đầu bằng "Câu 1:", "Câu 1." hoặc "Bài 1:".'
    );
  }

  const questions = [];
  const warnings = [];

  for (let i = 0; i < starts.length; i++) {
    const current = starts[i];
    const endIdx = i + 1 < starts.length ? starts[i + 1].startIdx : cleanedText.length;
    let block = cleanedText.slice(current.contentStartIdx, endIdx).trim();

    // Tách Lời giải nếu có
    let explanation = '';
    const expMatch = block.match(/(?:^|\n)\s*(?:Lời\s*giải|Giải\s*thích|Hướng\s*dẫn)\s*[:.]\s*([\s\S]*)$/i);
    if (expMatch) {
      explanation = expMatch[1].trim();
      block = block.slice(0, expMatch.index).trim();
    }

    // Tìm các phương án A. B. C. D. (hỗ trợ có dấu * phía trước như *A.)
    const optRegex = /(?:^|\n|\s{2,})(\*?)\s*([A-D])\s*[.)]\s+/g;
    const optMatches = [];
    let om;
    while ((om = optRegex.exec(block)) !== null) {
      optMatches.push({
        isStarred: om[1] === '*',
        letter: om[2].toUpperCase(),
        matchStart: om.index,
        textStart: om.index + om[0].length,
      });
    }

    const content =
      optMatches.length > 0 ? block.slice(0, optMatches[0].matchStart).trim() : block.trim();

    const options = { A: '', B: '', C: '', D: '' };
    let detectedCorrect = null;

    for (let j = 0; j < optMatches.length; j++) {
      const curOpt = optMatches[j];
      const nextStart = j + 1 < optMatches.length ? optMatches[j + 1].matchStart : block.length;
      const optText = block.slice(curOpt.textStart, nextStart).trim();
      if (!options[curOpt.letter]) {
        options[curOpt.letter] = optText;
      }
      if (curOpt.isStarred) {
        detectedCorrect = curOpt.letter;
      }
    }

    if (!detectedCorrect && answerMap.has(current.number)) {
      detectedCorrect = answerMap.get(current.number);
    }

    const missingOpts = ['A', 'B', 'C', 'D'].filter((k) => !options[k]);
    if (missingOpts.length > 0) {
      warnings.push(`Câu ${current.number}: Thiếu phương án ${missingOpts.join(', ')}.`);
    }
    if (!detectedCorrect) {
      warnings.push(`Câu ${current.number}: Chưa xác định đáp án đúng (tạm đặt mặc định A).`);
    }

    questions.push({
      orderIndex: i,
      sourceNumber: current.number,
      content: content || `Câu ${current.number}`,
      optionA: options.A,
      optionB: options.B,
      optionC: options.C,
      optionD: options.D,
      correctOption: detectedCorrect || 'A',
      explanation: explanation || '',
      points: 1,
    });
  }

  return {
    questions,
    warnings,
    totalParsed: questions.length,
  };
}
