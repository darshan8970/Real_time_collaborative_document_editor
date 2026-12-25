import React, { useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Plus,
  Download,
  FileSpreadsheet,
  ArrowLeft,
  Table,
  FileText,
} from 'lucide-react';

// Convert 0-based column index to Excel column letter (0 -> A, 25 -> Z, 26 -> AA)
function getColumnLabel(index) {
  let label = '';
  let n = index;
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export default function SpreadsheetView({
  sheets: initialSheets,
  filename,
  onClose,
  onInsertAsText,
}) {
  const [sheets, setSheets] = useState(() => {
    if (!initialSheets || initialSheets.length === 0) {
      return [{ name: 'Sheet1', rows: [['', '', ''], ['', '', ''], ['', '', '']] }];
    }
    return initialSheets.map((s) => ({
      name: s.name,
      rows: s.rows && s.rows.length > 0 ? s.rows.map((r) => [...r]) : [['', '', '']],
    }));
  });
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [selectedCell, setSelectedCell] = useState({ row: 0, col: 0 });

  const activeSheet = sheets[activeSheetIdx] || sheets[0];
  const colCount = Math.max(
    1,
    ...activeSheet.rows.map((r) => (Array.isArray(r) ? r.length : 0)),
    8
  );

  const handleCellChange = (rowIdx, colIdx, value) => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx) return sheet;
        const newRows = sheet.rows.map((r) => [...r]);
        while (newRows[rowIdx].length <= colIdx) {
          newRows[rowIdx].push('');
        }
        newRows[rowIdx][colIdx] = value;
        return { ...sheet, rows: newRows };
      })
    );
  };

  const handleAddRow = () => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx) return sheet;
        return {
          ...sheet,
          rows: [...sheet.rows, Array(colCount).fill('')],
        };
      })
    );
  };

  const handleAddColumn = () => {
    setSheets((prev) =>
      prev.map((sheet, idx) => {
        if (idx !== activeSheetIdx) return sheet;
        return {
          ...sheet,
          rows: sheet.rows.map((r) => {
            const copy = [...r];
            while (copy.length < colCount) copy.push('');
            copy.push('');
            return copy;
          }),
        };
      })
    );
  };

  const handleExportXlsx = () => {
    const wb = XLSX.utils.book_new();
    sheets.forEach((sheet) => {
      const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
      XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sheet');
    });
    const baseName = (filename || 'spreadsheet').replace(/\.[^/.]+$/, '');
    XLSX.writeFile(wb, `${baseName}.xlsx`);
  };

  const handleExportCsv = () => {
    const ws = XLSX.utils.aoa_to_sheet(activeSheet.rows);
    const csv = XLSX.utils.sheet_to_csv(ws);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const baseName = (filename || 'spreadsheet').replace(/\.[^/.]+$/, '');
    a.href = url;
    a.download = `${baseName}_${activeSheet.name}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleInsertTableText = () => {
    if (!onInsertAsText) return;
    const text = activeSheet.rows
      .filter((r) => r.some((cell) => String(cell ?? '').trim() !== ''))
      .map((r) => r.map((cell) => String(cell ?? '')).join('\t'))
      .join('\n');
    onInsertAsText(text, activeSheet.name);
  };

  const activeCellValue =
    activeSheet.rows[selectedCell.row]?.[selectedCell.col] ?? '';
  const activeCellRef = `${getColumnLabel(selectedCell.col)}${selectedCell.row + 1}`;

  return (
    <div className="editor-3d-shell rounded-[1.25rem] overflow-hidden flex-1 flex flex-col min-h-[600px]">
      {/* Spreadsheet Toolbar */}
      <div className="px-4 py-3 border-b border-slate-700/60 bg-gradient-to-r from-emerald-950/60 via-slate-900/90 to-slate-900/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate flex items-center gap-2">
              {filename || 'Spreadsheet.xlsx'}
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                Excel View
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {activeSheet.rows.length} rows × {colCount} cols • Click any cell to edit
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddRow}
            className="btn-3d px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/70 text-xs font-medium flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Row</span>
          </button>
          <button
            type="button"
            onClick={handleAddColumn}
            className="btn-3d px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/70 text-xs font-medium flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Col</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-3d px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/70 text-xs font-medium flex items-center gap-1 cursor-pointer"
            title="Export active sheet as CSV"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportXlsx}
            className="btn-3d px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-emerald-600/25 cursor-pointer"
            title="Download edited Excel workbook (.xlsx)"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export .xlsx</span>
          </button>
          {onInsertAsText && (
            <button
              type="button"
              onClick={handleInsertTableText}
              className="btn-3d px-2.5 py-1.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
              title="Insert sheet data into rich-text editor"
            >
              <FileText className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">To Doc</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-3d px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700/70 text-xs font-medium flex items-center gap-1 cursor-pointer"
            title="Switch back to Document Editor"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Editor</span>
          </button>
        </div>
      </div>

      {/* Formula / Active Cell Bar */}
      <div className="px-3 py-1.5 bg-slate-950/90 border-b border-slate-800 flex items-center gap-2 text-xs">
        <span className="px-2 py-0.5 rounded bg-slate-800 text-emerald-300 font-mono font-bold border border-slate-700/60 min-w-[44px] text-center">
          {activeCellRef}
        </span>
        <span className="text-slate-500 font-mono font-semibold px-1">fx</span>
        <input
          type="text"
          value={activeCellValue}
          onChange={(e) => handleCellChange(selectedCell.row, selectedCell.col, e.target.value)}
          className="flex-1 bg-slate-900 border border-slate-800 focus:border-emerald-500/60 rounded px-2.5 py-1 text-slate-100 font-mono text-xs focus:outline-none"
          placeholder="Cell value..."
        />
      </div>

      {/* Scrollable Spreadsheet Grid */}
      <div className="flex-1 overflow-auto bg-[#0b1120]">
        <table className="border-collapse w-full text-xs table-fixed min-w-max">
          <thead className="sticky top-0 z-20">
            <tr>
              <th className="w-11 min-w-[44px] bg-slate-900 border border-slate-700/70 text-slate-500 font-semibold py-1.5 text-center sticky left-0 z-30">
                <Table className="w-3 h-3 mx-auto opacity-60" />
              </th>
              {Array.from({ length: colCount }).map((_, cIdx) => (
                <th
                  key={cIdx}
                  className={`min-w-[130px] border border-slate-700/70 py-1.5 px-2 text-center font-semibold select-none ${
                    selectedCell.col === cIdx
                      ? 'bg-emerald-900/50 text-emerald-300'
                      : 'bg-slate-900 text-slate-400'
                  }`}
                >
                  {getColumnLabel(cIdx)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {activeSheet.rows.map((row, rIdx) => (
              <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-800/30' : ''}>
                <td
                  className={`border border-slate-800 text-center font-mono text-[11px] select-none sticky left-0 z-10 ${
                    selectedCell.row === rIdx
                      ? 'bg-emerald-900/50 text-emerald-300 font-bold'
                      : 'bg-slate-900 text-slate-500'
                  }`}
                >
                  {rIdx + 1}
                </td>
                {Array.from({ length: colCount }).map((_, cIdx) => {
                  const isSelected = selectedCell.row === rIdx && selectedCell.col === cIdx;
                  const cellVal = row[cIdx] ?? '';
                  return (
                    <td
                      key={cIdx}
                      className={`border border-slate-800/90 p-0 ${
                        isSelected ? 'ring-2 ring-inset ring-emerald-400 bg-emerald-950/25' : ''
                      }`}
                    >
                      <input
                        type="text"
                        value={cellVal}
                        onFocus={() => setSelectedCell({ row: rIdx, col: cIdx })}
                        onChange={(e) => handleCellChange(rIdx, cIdx, e.target.value)}
                        className={`w-full h-full px-2.5 py-1.5 bg-transparent text-slate-100 focus:outline-none text-xs ${
                          rIdx === 0 ? 'font-semibold text-white' : ''
                        }`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Bottom Sheet Tabs */}
      <div className="px-3 py-2 bg-slate-950 border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto">
        {sheets.map((sheet, idx) => (
          <button
            key={`${sheet.name}-${idx}`}
            type="button"
            onClick={() => {
              setActiveSheetIdx(idx);
              setSelectedCell({ row: 0, col: 0 });
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              idx === activeSheetIdx
                ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-400/40'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-800'
            }`}
          >
            {sheet.name}
          </button>
        ))}
      </div>
    </div>
  );
}
