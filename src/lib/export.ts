'use client';

// html2canvas-pro and jspdf are dynamically imported to avoid
// loading ~250KB of unused JS on every page view.

export type ExportFormat = 'png' | 'pdf';

/**
 * Export a DOM element as PNG or PDF
 */
export async function exportElement(
  element: HTMLElement,
  filename: string,
  format: ExportFormat = 'png'
): Promise<void> {
  // Dynamic import — only loaded when user actually exports
  const html2canvas = (await import('html2canvas-pro')).default;

  // Temporarily add export styles
  element.classList.add('exporting');

  const canvas = await html2canvas(element, {
    backgroundColor: '#0f172a', // slate-900
    scale: 2, // High resolution
    useCORS: true,
    logging: false,
    // Add padding around the captured content
    x: -20,
    y: -20,
    width: element.scrollWidth + 40,
    height: element.scrollHeight + 40,
  });

  element.classList.remove('exporting');

  if (format === 'png') {
    // Download as PNG
    const link = document.createElement('a');
    link.download = `${filename}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  } else {
    // Download as PDF
    const { jsPDF } = await import('jspdf');
    const imgData = canvas.toDataURL('image/png');
    const imgWidth = canvas.width;
    const imgHeight = canvas.height;

    // A4 landscape or portrait based on aspect ratio
    const isLandscape = imgWidth > imgHeight;
    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 10;

    const availWidth = pageWidth - margin * 2;
    const availHeight = pageHeight - margin * 2;

    const ratio = Math.min(availWidth / imgWidth, availHeight / imgHeight);
    const finalWidth = imgWidth * ratio;
    const finalHeight = imgHeight * ratio;

    // Center on page
    const x = (pageWidth - finalWidth) / 2;
    const y = (pageHeight - finalHeight) / 2;

    pdf.addImage(imgData, 'PNG', x, y, finalWidth, finalHeight);
    pdf.save(`${filename}.pdf`);
  }
}
