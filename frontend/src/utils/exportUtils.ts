import type { jsPDF } from 'jspdf';
import { ChatMessage } from '../types';

export const exportToMarkdown = (messages: ChatMessage[], title = 'Document Reader Conversation') => {
  let content = `# ${title}\n\nExported on: ${new Date().toLocaleString()}\n\n---\n\n`;
  messages.forEach((message) => {
    content += `### ${message.role === 'user' ? 'You' : 'Answer'} (${message.timestamp})\n\n${message.content}\n\n`;
    if (message.sources?.length) {
      content += '**Retrieved sources:**\n';
      message.sources.forEach((source) => {
        content += `- **${source.source}** (Section ${source.chunk_index + 1}, ${(source.score * 100).toFixed(1)}%)\n  ${source.snippet.replace(/\n/g, ' ')}\n`;
      });
      content += '\n';
    }
    content += '---\n\n';
  });
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `rag-chat-export-${Date.now()}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
};

const plainText = (value: string) => value
  .replace(/```[^\n]*\n([\s\S]*?)```/g, '$1')
  .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
  .replace(/^\s{0,3}#{1,6}\s+/gm, '')
  .replace(/(\*\*|__|`)/g, '');

async function loadPdfFont(doc: jsPDF) {
  const response = await fetch(`${import.meta.env.BASE_URL}fonts/DejaVuSans.ttf`);
  if (!response.ok) throw new Error('Could not load the PDF font.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let start = 0; start < bytes.length; start += 8192) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
  }
  doc.addFileToVFS('DejaVuSans.ttf', btoa(binary));
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
  doc.setFont('DejaVuSans', 'normal');
}

export const exportToPDF = async (messages: ChatMessage[], title = 'Document Reader Conversation') => {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF();
  await loadPdfFont(doc);
  const margin = 16;
  const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;
  const bottom = doc.internal.pageSize.getHeight() - margin;
  let y = margin;

  const write = (value: string, fontSize = 10, lineHeight = 5.5) => {
    doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(plainText(value), maxWidth) as string[];
    for (const line of lines) {
      if (y + lineHeight > bottom) { doc.addPage(); y = margin; }
      doc.text(line, margin, y);
      y += lineHeight;
    }
  };

  write(title, 16, 8);
  y += 2;
  doc.setTextColor(95, 105, 99);
  write(`Exported: ${new Date().toLocaleString()}`, 9, 5);
  y += 7;

  messages.forEach((message) => {
    if (y + 18 > bottom) { doc.addPage(); y = margin; }
    doc.setTextColor(47, 105, 86);
    write(`${message.role === 'user' ? 'You' : 'Answer'} · ${message.timestamp}`, 11, 7);
    doc.setTextColor(32, 42, 39);
    write(message.content);
    y += 4;
    if (message.sources?.length) {
      doc.setTextColor(95, 105, 99);
      write('Retrieved sources', 9, 6);
      message.sources.forEach((source) => {
        write(`${source.source} · Section ${source.chunk_index + 1} · ${(source.score * 100).toFixed(1)}%`, 9, 5);
        write(source.snippet, 9, 5);
        y += 3;
      });
    }
    y += 8;
  });
  doc.save(`rag-chat-export-${Date.now()}.pdf`);
};
