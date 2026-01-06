
import React, { useState, useEffect } from 'react';
import { User, Vehicle, INITIAL_CAR_MODELS, INITIAL_COLORS, RESPONSIBLE_SHOPS } from '../types';
import { db } from '../services/supabaseService';
import { ArrowLeft, Plus, CheckCircle, Edit, Check, Loader2, Minus, X, Save, Trash2 } from 'lucide-react';

interface FastRepairProps {
  user: User;
  onBack: () => void;
}

export default function FastRepair({ user, onBack }: FastRepairProps) {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [editMode, setEditMode] = useState(false);
  
  const [carForm, setCarForm] = useState<Partial<Vehicle>>({
    vin: '', model: INITIAL_CAR_MODELS[0], color: INITIAL_COLORS[0], 
    origin: 'FINAL LINE', destination: 'FAST REPAIR', missingParts: [], responsible: []
  });
  const [otherOrigin, setOtherOrigin] = useState('');
  const [newMissingPart, setNewMissingPart] = useState('');

  useEffect(() => { refresh(); }, []);

  const refresh = async () => {
    setLoading(true);
    try { const data = await db.getVehicles(); setVehicles(data); } finally { setLoading(false); }
  };

  const openAdd = () => {
    setEditMode(false);
    setCarForm({ vin: '', model: INITIAL_CAR_MODELS[0], color: INITIAL_COLORS[0], origin: 'FINAL LINE', destination: 'FAST REPAIR', missingParts: [], responsible: [] });
    setShowModal(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditMode(true);
    setCarForm({ ...v });
    if (!['FINAL LINE', 'PARKING', 'OFFLINE'].includes(v.origin)) {
      setOtherOrigin(v.origin);
    }
    setShowModal(true);
  };

  const moveToAOFF = async (vin: string) => {
    if (!confirm('Mark vehicle as finished (AOFF)?')) return;
    try {
      await db.updateVehicle(vin, { status: 'AOFF', finishedAt: new Date().toISOString() });
      await db.logHistory(vin, 'MOVE_AOFF', user.fullName, 'Moved to AOFF status', 'FAST_REPAIR');
      refresh();
    } catch (error) {
      console.error("Error moving to AOFF:", error);
      alert('Failed to update vehicle status');
    }
  };

  const handleSave = async () => {
    if (!carForm.vin || carForm.vin.trim().length !== 17) return alert('VIN must be 17 chars.');
    setIsSaving(true);
    const finalOrigin = carForm.origin === 'OTHERS' ? otherOrigin : carForm.origin;
    try {
        const payload = {
          ...carForm,
          origin: finalOrigin || 'FINAL LINE',
          vin: carForm.vin.trim().toUpperCase(),
        } as Vehicle;

        if (editMode) {
          await db.updateVehicle(payload.vin, payload);
          await db.logHistory(payload.vin, 'UPDATE_VEHICLE', user.fullName, 'Updated info in Fast Repair', 'FAST_REPAIR');
        } else {
          payload.status = 'FAST REPAIR';
          payload.createdAt = new Date().toISOString();
          payload.createdBy = user.fullName;
          await db.addVehicle(payload);
          await db.logHistory(payload.vin, 'ADD_VEHICLE', user.fullName, 'Added to Fast Repair', 'FAST_REPAIR');
        }
        setShowModal(false);
        refresh();
    } finally { setIsSaving(false); }
  };

  const toggleResponsible = (shop: string) => {
    const current = carForm.responsible || [];
    const updated = current.includes(shop) ? current.filter(s => s !== shop) : [...current, shop];
    setCarForm({ ...carForm, responsible: updated });
  };

  const addPart = () => {
    if(!newMissingPart.trim()) return;
    setCarForm({ ...carForm, missingParts: [...(carForm.missingParts || []), newMissingPart.trim().toUpperCase()] });
    setNewMissingPart('');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700 transition"><ArrowLeft /></button>
          <h2 className="text-2xl font-bold uppercase tracking-tight">Fast Repair</h2>
        </div>
        <button onClick={openAdd} className="bg-blue-600 px-4 py-2 rounded flex items-center gap-2 hover:bg-blue-700 shadow-lg transition">
          <Plus size={18} /> Add Car
        </button>
      </div>

      <div className="bg-slate-900 rounded-xl border border-slate-800 p-6 shadow-2xl">
        <input className="w-full bg-slate-800 p-3 rounded-lg mb-4 text-white border border-slate-700 outline-none" placeholder="Search VIN..." value={search} onChange={e => setSearch(e.target.value)} />
        {loading ? <div className="text-center py-20 opacity-20"><Loader2 className="animate-spin mx-auto" /></div> : (
            <div className="space-y-3">
              {vehicles.filter(v => v.vin.includes(search.toUpperCase())).map((car, idx) => (
                <div key={idx} className={`p-4 rounded-xl border flex items-center justify-between bg-slate-800 ${car.status === 'AOFF' ? 'border-green-500/50 opacity-60' : 'border-slate-700'}`}>
                  <div>
                    <div className="font-mono text-lg font-bold flex items-center gap-2">
                       {car.vin}
                       {car.missingParts?.length > 0 && <span className="bg-orange-600/20 text-orange-500 text-[10px] px-2 py-0.5 rounded border border-orange-500/50 uppercase font-black">Parts Missing</span>}
                    </div>
                    <div className="text-sm opacity-60">
                       {car.model} | {car.color} | From: {car.origin} | Resp: {car.responsible?.join(', ')}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => openEdit(car)} className="p-2 bg-slate-700 hover:bg-slate-600 rounded-xl transition" title="Edit"><Edit size={18}/></button>
                    {car.status !== 'AOFF' && (
                      <button onClick={() => moveToAOFF(car.vin)} className="p-2 bg-green-600 hover:bg-green-700 rounded-xl transition" title="Mark as finished"><CheckCircle size={18}/></button>
                    )}
                    {car.status === 'AOFF' && <Check className="text-green-500" strokeWidth={3} />}
                  </div>
                </div>
              ))}
            </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-50 backdrop-blur-md p-4">
           <div className="bg-slate-800 p-8 rounded-[2rem] w-full max-w-lg border border-slate-700 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-2xl font-black uppercase text-blue-400">{editMode ? 'Edit' : 'Register'} Vehicle</h3>
                <button onClick={() => setShowModal(false)} className="text-slate-500 hover:text-white transition"><X /></button>
              </div>
              <div className="space-y-4">
                 <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1 block">VIN (17 chars)</label>
                    <input disabled={editMode} className="w-full bg-slate-900 p-3 rounded-xl border border-slate-600 text-white uppercase font-mono tracking-widest outline-none focus:border-blue-500 transition-all" placeholder="VIN..." maxLength={17} value={carForm.vin} onChange={e => setCarForm({...carForm, vin: e.target.value.toUpperCase()})} />
                 </div>
                 <div className="grid grid-cols-2 gap-4">
                    <div>
                        <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1 block">Model</label>
                        <select className="w-full bg-slate-900 p-3 rounded-xl border border-slate-600 text-white outline-none focus:border-blue-500 transition-all" value={carForm.model} onChange={e => setCarForm({...carForm, model: e.target.value})}>
                            {INITIAL_CAR_MODELS.map(m => <option key={m}>{m}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1 block">Color</label>
                        <select className="w-full bg-slate-900 p-3 rounded-xl border border-slate-600 text-white outline-none focus:border-blue-500 transition-all" value={carForm.color} onChange={e => setCarForm({...carForm, color: e.target.value})}>
                            {INITIAL_COLORS.map(c => <option key={c}>{c}</option>)}
                        </select>
                    </div>
                 </div>
                 
                 <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1 block">Origin</label>
                    <div className="flex gap-2">
                        <select className="flex-1 bg-slate-900 p-3 rounded-xl border border-slate-600 text-white outline-none focus:border-blue-500 transition-all" value={['FINAL LINE', 'PARKING', 'OFFLINE'].includes(carForm.origin!) ? carForm.origin : 'OTHERS'} onChange={e => setCarForm({...carForm, origin: e.target.value})}>
                            <option value="FINAL LINE">FINAL LINE</option>
                            <option value="PARKING">PARKING</option>
                            <option value="OFFLINE">OFFLINE</option>
                            <option value="OTHERS">OTHERS</option>
                        </select>
                        {carForm.origin === 'OTHERS' && (
                           <input className="flex-1 bg-slate-900 p-3 rounded-xl border border-slate-600 text-white outline-none" placeholder="Specify..." value={otherOrigin} onChange={e => setOtherOrigin(e.target.value)} />
                        )}
                    </div>
                 </div>

                 <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1 block">Responsible Shops</label>
                    <div className="grid grid-cols-2 gap-2 bg-slate-900 p-4 rounded-xl border border-slate-600 max-h-40 overflow-auto custom-scrollbar">
                        {RESPONSIBLE_SHOPS.map(s => (
                          <label key={s} className="flex items-center gap-2 cursor-pointer group p-1 hover:bg-slate-800 rounded transition-all">
                             <input type="checkbox" checked={carForm.responsible?.includes(s)} onChange={() => toggleResponsible(s)} className="w-4 h-4 rounded bg-slate-700 border-slate-600 text-blue-600 focus:ring-blue-500" />
                             <span className="text-[11px] text-slate-300 group-hover:text-white transition uppercase font-bold">{s}</span>
                          </label>
                        ))}
                    </div>
                 </div>

                 <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1 block">Missing Parts</label>
                    <div className="flex gap-2 mb-2">
                        <input className="flex-1 bg-slate-900 p-2 rounded-xl border border-slate-600 text-sm outline-none focus:border-blue-500" value={newMissingPart} onChange={e => setNewMissingPart(e.target.value)} placeholder="Part name..." />
                        <button onClick={addPart} className="bg-blue-600 px-4 rounded-xl hover:bg-blue-700 transition-all"><Plus size={18}/></button>
                    </div>
                    <div className="flex flex-wrap gap-2 max-h-24 overflow-auto custom-scrollbar">
                        {carForm.missingParts?.map((p, i) => (
                           <span key={i} className="bg-slate-700 text-[10px] px-3 py-1 rounded-full flex items-center gap-2 font-bold text-slate-200">
                              {p}
                              <button onClick={() => setCarForm({...carForm, missingParts: carForm.missingParts?.filter((_,idx)=>idx!==i)})} className="text-red-400 hover:text-red-300"><Minus size={14}/></button>
                           </span>
                        ))}
                    </div>
                 </div>

                 <div>
                    <label className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-1 block">Observations</label>
                    <textarea className="w-full bg-slate-900 p-3 rounded-xl border border-slate-600 text-white h-24 outline-none resize-none focus:border-blue-500 transition-all" value={carForm.observations} onChange={e => setCarForm({...carForm, observations: e.target.value})} placeholder="Notes..." />
                 </div>
              </div>
              <div className="flex gap-4 pt-2">
                <button onClick={() => setShowModal(false)} className="flex-1 py-4 bg-slate-700 rounded-2xl font-bold uppercase text-xs tracking-widest hover:bg-slate-600 transition">Cancel</button>
                <button onClick={handleSave} disabled={isSaving} className="flex-1 py-4 bg-blue-600 rounded-2xl font-black uppercase text-xs tracking-widest shadow-xl disabled:opacity-50 flex items-center justify-center gap-2 hover:bg-blue-700 transition">
                   {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} {editMode ? 'Update' : 'Save'}
                </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
}
