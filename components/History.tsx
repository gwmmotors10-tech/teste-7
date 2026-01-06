
import React, { useState, useEffect } from 'react';
import { User, HistoryCategory, ReworkSession, RequestPart, HistoryLog } from '../types';
import { db } from '../services/supabaseService';
import { ArrowLeft, Download, Clock, Package, UserCheck, CheckCircle2 } from 'lucide-react';

interface Props {
  user: User;
  onBack: () => void;
}

export default function History({ user, onBack }: Props) {
  const [history, setHistory] = useState<HistoryLog[]>([]);
  const [reworks, setReworks] = useState<ReworkSession[]>([]);
  const [requests, setRequests] = useState<RequestPart[]>([]);
  const [activeTab, setActiveTab] = useState<HistoryCategory | 'ALL' | 'SUPPLY_LINE' | 'SUPPLY_REPAIR'>('ALL');
  
  const canAccessHistory = user.role === 'Admin' || user.permissions.includes('HISTORY') || user.permissions.includes('VIEW_ALL_LOGS');

  useEffect(() => {
    if (canAccessHistory) {
      db.getHistory().then(setHistory);
      db.getReworks().then(setReworks);
      db.getRequests().then(setRequests);
    }
  }, [canAccessHistory]);

  const handleExport = () => {
    db.exportData(history, "VTS_Full_History");
  };

  if (!canAccessHistory) {
    return <div className="text-center py-20 text-red-500 font-bold">Access Denied</div>;
  }

  const renderContent = () => {
    if (activeTab === 'REWORKERS') {
      return (
        <table className="w-full text-left">
           <thead className="bg-slate-800 sticky top-0 shadow-lg z-10">
              <tr className="text-[10px] uppercase text-slate-400 tracking-widest">
                 <th className="p-4">Start</th>
                 <th className="p-4">VIN</th>
                 <th className="p-4">Responsible</th>
                 <th className="p-4">Defects</th>
                 <th className="p-4">Materials Used</th>
              </tr>
           </thead>
           <tbody className="divide-y divide-slate-800 text-sm">
              {reworks.map(r => (
                <tr key={r.id} className="hover:bg-slate-800/50 transition-colors">
                   <td className="p-4">{new Date(r.startTime).toLocaleString()}</td>
                   <td className="p-4 font-mono text-blue-400">{r.vin}</td>
                   <td className="p-4 font-bold">{r.user}</td>
                   <td className="p-4">{r.defectsCount}</td>
                   <td className="p-4 text-xs italic text-slate-400">
                     {r.materials.map(m => `${m.name} (x${m.qty})`).join(', ') || 'None'}
                   </td>
                </tr>
              ))}
           </tbody>
        </table>
      );
    }

    if (activeTab === 'SUPPLY_LINE' || activeTab === 'SUPPLY_REPAIR') {
      const type = activeTab === 'SUPPLY_LINE' ? 'LINE' : 'REPAIR';
      return (
        <table className="w-full text-left">
           <thead className="bg-slate-800 sticky top-0 shadow-lg z-10">
              <tr className="text-[10px] uppercase text-slate-400 tracking-widest">
                 <th className="p-4">Requisição (User/Time)</th>
                 <th className="p-4">Part Details</th>
                 <th className="p-4">Aprovação (Approver/Time)</th>
                 <th className="p-4">Retirada (Batch/Case)</th>
                 <th className="p-4">Recebimento (User/Time)</th>
              </tr>
           </thead>
           <tbody className="divide-y divide-slate-800 text-xs">
              {requests.filter(r => r.type === type).map(r => (
                <tr key={r.id} className="hover:bg-slate-800/50 transition-colors">
                   <td className="p-4">
                      <div className="font-bold">{r.requester}</div>
                      <div className="text-slate-500">{new Date(r.requestedAt).toLocaleString()}</div>
                   </td>
                   <td className="p-4">
                      <div className="font-mono font-bold text-blue-400">{r.partNumber}</div>
                      <div>{r.partName} (x{r.quantity})</div>
                   </td>
                   <td className="p-4">
                      {r.approvedAt ? (
                        <>
                          <div className="font-bold text-green-500">{r.processedBy}</div>
                          <div className="text-slate-500">{new Date(r.approvedAt).toLocaleString()}</div>
                        </>
                      ) : '-'}
                   </td>
                   <td className="p-4">
                      {r.batchRetirada ? (
                        <div>B:{r.batchRetirada} / C:{r.caseRetirada}</div>
                      ) : '-'}
                   </td>
                   <td className="p-4">
                      {r.receivedAt ? (
                        <>
                          <div className="font-bold text-blue-500">{r.receiverName}</div>
                          <div className="text-slate-500">{new Date(r.receivedAt).toLocaleString()}</div>
                        </>
                      ) : '-'}
                   </td>
                </tr>
              ))}
           </tbody>
        </table>
      );
    }

    return (
      <table className="w-full text-left">
        <thead className="bg-slate-800 sticky top-0 shadow-lg z-10">
            <tr className="text-[10px] uppercase text-slate-400 tracking-widest">
                <th className="p-4">Date</th>
                <th className="p-4">User</th>
                <th className="p-4">Action</th>
                <th className="p-4">Category</th>
                <th className="p-4">Details</th>
            </tr>
        </thead>
        <tbody className="divide-y divide-slate-800 text-sm">
            {history.filter(h => activeTab === 'ALL' || h.category === activeTab).map(log => (
            <tr key={log.id} className="hover:bg-slate-800/50 transition-colors">
                <td className="p-4 text-slate-500 text-xs">{new Date(log.date).toLocaleString()}</td>
                <td className="p-4 font-bold">{log.user}</td>
                <td className="p-4 uppercase font-black text-xs tracking-tighter">{log.action}</td>
                <td className="p-4 text-[10px] font-black uppercase text-slate-500">{log.category}</td>
                <td className="p-4 text-slate-400 text-xs italic">{log.details}</td>
            </tr>
            ))}
        </tbody>
      </table>
    );
  };

  return (
    <div className="flex flex-col min-h-screen pb-10">
       <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-4">
                <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700 transition shadow-lg"><ArrowLeft /></button>
                <h2 className="text-2xl font-black uppercase tracking-tighter">System History</h2>
            </div>
            <button onClick={handleExport} className="bg-green-600 hover:bg-green-700 px-6 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 transition-all shadow-lg">
                <Download size={14} /> Export All XLSX
            </button>
       </div>

       <div className="flex gap-4 border-b border-slate-800 mb-6 overflow-x-auto no-scrollbar">
          {['ALL', 'BOX_REPAIR', 'PARKING', 'REWORKERS', 'SUPPLY_LINE', 'SUPPLY_REPAIR', 'KPI', 'FAST_REPAIR'].map(t => (
            <button key={t} onClick={() => setActiveTab(t as any)} className={`px-6 py-4 text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${activeTab === t ? 'border-b-4 border-blue-500 text-blue-400 bg-blue-500/5' : 'text-slate-500 hover:text-slate-300'}`}>{t}</button>
          ))}
       </div>

       <div className="bg-slate-900 border border-slate-800 rounded-[2rem] overflow-hidden flex-1 shadow-2xl overflow-auto">
          {renderContent()}
       </div>
    </div>
  );
}
