'use client';

import { useState, useRef, useEffect } from 'react';
import { Download, Image as ImageIcon, FileText, Loader2 } from 'lucide-react';
import { exportElement, ExportFormat } from '@/lib/export';

interface ExportMenuProps {
  targetRef: React.RefObject<HTMLElement | null>;
  filename: string;
}

export default function ExportMenu({ targetRef, filename }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const handleExport = async (format: ExportFormat) => {
    if (!targetRef.current) return;
    setExporting(format);
    setOpen(false);
    try {
      await exportElement(targetRef.current, filename, format);
    } catch (err) {
      console.error('Export failed:', err);
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen(!open)}
        disabled={!!exporting}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/10 border border-white/10 transition-all"
      >
        {exporting ? (
          <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang xuất...</>
        ) : (
          <><Download className="w-3.5 h-3.5" /> Xuất</>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 bg-slate-800 border border-white/10 rounded-xl shadow-2xl shadow-black/50 overflow-hidden min-w-[160px] animate-fadeIn">
          <button
            onClick={() => handleExport('png')}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <ImageIcon className="w-4 h-4 text-emerald-400" />
            Xuất ảnh PNG
          </button>
          <div className="h-px bg-white/5" />
          <button
            onClick={() => handleExport('pdf')}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-slate-300 hover:text-white hover:bg-white/5 transition-colors"
          >
            <FileText className="w-4 h-4 text-red-400" />
            Xuất PDF
          </button>
        </div>
      )}
    </div>
  );
}
