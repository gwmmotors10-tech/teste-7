
import React, { useState, useEffect, useMemo } from 'react';
import { User, ParkingSpot, SHOPS } from '../types';
import { db } from '../services/supabaseService';
import { Search, ArrowLeft, Plus, Minus, MapPin, Megaphone, Settings, Save, X, Move, Trash2, Edit3 } from 'lucide-react';

interface BoxRepairProps {
  user: User;
  onBack: () => void;
  mode?: 'BOX_REPAIR' | 'PARKING';
}

export default function BoxRepair({ user, onBack, mode = 'BOX_REPAIR' }: BoxRepairProps) {
  const [spots, setSpots] = useState<ParkingSpot[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchVin, setSearchVin] = useState('');
  const [highlightedSpotId, setHighlightedSpotId] = useState<string | null>(null);
  const [selectedSpot, setSelectedSpot] = useState<ParkingSpot | null>(null);
  const [allocationForm, setAllocationForm] = useState({ vin: '', shop: SHOPS[0], obs: '', missingParts: [] as string[] });
  const [newMissingPart, setNewMissingPart] = useState('');
  const [isManageMode, setIsManageMode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSwapMode, setIsSwapMode] = useState(false);

  const canManageLayout = user.role === 'Admin' || user.permissions.includes('MANAGE_LAYOUT');
  const canSetPriority = user.role === 'Admin' || user.permissions.includes('SET_PRIORITY');
  const canCallQuality = user.role === 'Admin' || user.permissions.includes('CALL_QUALITY');

  useEffect(() => {
    loadSpots();
    const interval = setInterval(loadSpots, 5000);
    return () => clearInterval(interval);
  }, [mode]);

  const loadSpots = async () => {
    try {
      const data = await db.getSpots(mode);
      setSpots(data);
      setLoading(false);
    } catch (error) {
      console.error("Error loading spots:", error);
    }
  };

  const handleSearch = () => {
    if (!searchVin) return;
    const found = spots.find(s => s.vin && (s.vin === searchVin || s.vin.endsWith(searchVin)));
    if (found) {
      setHighlightedSpotId(found.id);
      setTimeout(() => setHighlightedSpotId(null), 5000);
      document.getElementById(`spot-${found.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSpotClick = async (spot: ParkingSpot) => {
    if (user.role === 'Visitor' || isSubmitting) return;

    if (isSwapMode && selectedSpot) {
      if (spot.vin) {
        alert("Destination spot must be empty.");
        return;
      }
      setIsSubmitting(true);
      await db.swapSpots(selectedSpot.id, spot.id, user.fullName);
      setIsSubmitting(false);
      setIsSwapMode(false);
      setSelectedSpot(null);
      loadSpots();
      return;
    }

    setAllocationForm({ 
      vin: spot.vin || '', 
      shop: spot.shop || SHOPS[0], 
      obs: spot.observations || '', 
      missingParts: spot.missingParts || [] 
    });
    setSelectedSpot(spot);
  };

  const handleCallQuality = async () => {
    if(!selectedSpot || !canCallQuality || isSubmitting) return;
    setIsSubmitting(true);
    const newState = !selectedSpot.callQuality;
    await db.updateSpot(selectedSpot.id, { callQuality: newState });
    if(newState) await db.logHistory(selectedSpot.vin || 'N/A', 'QUALITY_CALL', user.fullName, `Quality call at spot ${selectedSpot.id}`, mode === 'BOX_REPAIR' ? 'BOX_REPAIR' : 'PARKING');
    setIsSubmitting(false);
    setSelectedSpot(null);
    loadSpots();
  };

  const handleAllocate = async () => {
    if (!selectedSpot || isSubmitting) return;
    if (allocationForm.vin.trim().length !== 17) {
      alert("VIN must be 17 characters.");
      return;
    }
    setIsSubmitting(true);
    try {
      await db.updateSpot(selectedSpot.id, { 
        vin: allocationForm.vin.trim().toUpperCase(), 
        allocatedBy: user.fullName, 
        allocatedAt: selectedSpot.allocatedAt || new Date().toISOString(), 
        shop: allocationForm.shop, 
        observations: allocationForm.obs,
        missingParts: allocationForm.missingParts,
        callQuality: false 
      });
      await db.logHistory(allocationForm.vin, 'ALLOCATION_UPDATE', user.fullName, `Updated spot ${selectedSpot.id}`, mode === 'BOX_REPAIR' ? 'BOX_REPAIR' : 'PARKING');
      setSelectedSpot(null);
      await loadSpots();
    } catch (err) {
      alert("Action failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeallocate = async () => {
    if (!selectedSpot || !selectedSpot.vin || isSubmitting) return;
    if (!confirm("Are you sure you want to deallocate this vehicle?")) return;
    setIsSubmitting(true);
    try {
      await db.updateSpot(selectedSpot.id, { vin: null, allocatedBy: null, allocatedAt: null, shop: null, waitingParts: false, priority: false, callQuality: false, missingParts: [], observations: null });
      await db.logHistory(selectedSpot.vin, 'DEALLOCATION', user.fullName, `Removed from ${selectedSpot.id}`, mode === 'BOX_REPAIR' ? 'BOX_REPAIR' : 'PARKING');
      setSelectedSpot(null);
      await loadSpots();
    } catch (err) {
      alert("Deallocation failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const addMissingPart = () => {
    if (!newMissingPart.trim()) return;
    setAllocationForm({ ...allocationForm, missingParts: [...allocationForm.missingParts, newMissingPart.trim().toUpperCase()] });
    setNewMissingPart('');
  };

  const removeMissingPart = (index: number) => {
    const updated = [...allocationForm.missingParts];
    updated.splice(index, 1);
    setAllocationForm({ ...allocationForm, missingParts: updated });
  };

  // --- Layout Management Handlers ---
  const handleAddLane = async () => {
    const name = prompt("Enter new lane name:");
    if (!name) return;
    const count = parseInt(prompt("Number of initial spots:", "10") || "0");
    if (isNaN(count) || count <= 0) return;
    setLoading(true);
    await db.addNewLane(mode!, name.toUpperCase(), count);
    await loadSpots();
  };

  const handleRenameLane = async (oldName: string) => {
    const newName = prompt("Enter new name for lane " + oldName + ":", oldName);
    if (!newName || newName === oldName) return;
    setLoading(true);
    await db.renameLane(mode!, oldName, newName.toUpperCase());
    await loadSpots();
  };

  const handleDeleteLane = async (lane: string) => {
    if (!confirm(`Delete entire Lane ${lane}? This will remove all empty spots.`)) return;
    setLoading(true);
    try {
        await db.deleteLane(mode!, lane);
        await loadSpots();
    } catch (e: any) {
        alert(e.message);
        setLoading(false);
    }
  };

  const handleAddSpotToLane = async (lane: string) => {
    await db.addSpotToLane(mode!, lane);
    await loadSpots();
  };

  const handleRemoveSpotFromLane = async (lane: string) => {
    try {
      await db.removeSpotFromLane(mode!, lane);
      await loadSpots();
    } catch (e: any) {
      alert(e.message);
    }
  };
  // ---------------------------------

  const lanes = useMemo(() => {
    const grouped: Record<string, ParkingSpot[]> = {};
    spots.forEach(spot => {
      if (!grouped[spot.lane]) grouped[spot.lane] = [];
      grouped[spot.lane].push(spot);
    });
    return grouped;
  }, [spots]);

  const sortedLaneKeys = Object.keys(lanes).sort((a,b) => a.localeCompare(b));

  return (
    <div className="fixed inset-0 bg-slate-950 flex flex-col p-6 overflow-hidden pt-24">
      <div className="flex justify-between items-center mb-10 shrink-0 px-4">
        <div className="flex items-center gap-4">
          <button onClick={onBack} className="p-2 bg-slate-800 rounded-full hover:bg-slate-700 transition shadow-lg"><ArrowLeft /></button>
          <h2 className="text-4xl font-black tracking-tighter uppercase text-white drop-shadow-2xl">
            {mode === 'BOX_REPAIR' ? 'Box Repair' : 'Parking'}
          </h2>
        </div>
        <div className="flex gap-4 items-center">
           {isSwapMode && <span className="bg-blue-600 text-white px-4 py-2 rounded-full text-xs font-bold animate-pulse shadow-lg">SWAP MODE: Select destination spot</span>}
           
           {canManageLayout && (
             <div className="flex gap-2">
                {isManageMode && (
                  <button onClick={handleAddLane} className="bg-green-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-green-700 transition shadow-lg">
                    <Plus size={18} /> New Lane
                  </button>
                )}
                <button onClick={() => setIsManageMode(!isManageMode)} className={`p-2.5 rounded-xl flex items-center gap-2 transition shadow-lg ${isManageMode ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'}`}>
                  <Settings size={20} /> {isManageMode ? 'Exit Layout' : 'Manage Layout'}
                </button>
             </div>
           )}

           <div className="flex bg-slate-800 rounded-xl border border-slate-700 overflow-hidden shadow-lg">
             <input type="text" placeholder="Search VIN..." className="bg-transparent px-5 py-2.5 outline-none w-64 text-sm font-medium" value={searchVin} onChange={e => setSearchVin(e.target.value)} />
             <button onClick={handleSearch} className="px-5 bg-blue-600 hover:bg-blue-700 transition"><Search size={20} /></button>
           </div>
        </div>
      </div>

      <div className="flex-1 rounded-[2.5rem] border border-slate-800 p-8 shadow-inner overflow-auto bg-slate-900/50 backdrop-blur-sm">
          <div className="flex flex-col gap-14 min-w-[1400px]">
            {loading ? <div className="text-center py-20 opacity-20 text-3xl font-black uppercase italic">Loading Layout...</div> : (
              sortedLaneKeys.map(lane => (
                <div key={lane} className="flex flex-col gap-5">
                   <div className="flex items-center justify-between pr-8">
                      <div className="flex items-center gap-4">
                        <div className="bg-yellow-500 text-black font-black px-8 py-2 rounded-r-2xl shadow-xl text-lg tracking-widest">LANE {lane}</div>
                        {isManageMode && (
                          <div className="flex gap-2 bg-slate-800/50 p-1 rounded-xl border border-slate-700/50 backdrop-blur-md">
                            <button onClick={() => handleRenameLane(lane)} className="p-2 hover:bg-blue-600/20 text-blue-400 rounded-lg transition" title="Rename Lane"><Edit3 size={18}/></button>
                            <button onClick={() => handleAddSpotToLane(lane)} className="p-2 hover:bg-green-600/20 text-green-400 rounded-lg transition" title="Add Spot"><Plus size={18}/></button>
                            <button onClick={() => handleRemoveSpotFromLane(lane)} className="p-2 hover:bg-red-600/20 text-red-400 rounded-lg transition" title="Remove Spot"><Minus size={18}/></button>
                            <button onClick={() => handleDeleteLane(lane)} className="p-2 hover:bg-red-600 text-white rounded-lg transition" title="Delete Lane"><Trash2 size={18}/></button>
                          </div>
                        )}
                      </div>
                      <span className="text-xs font-black text-slate-600 uppercase tracking-widest">{lanes[lane].length} Spots</span>
                   </div>
                   <div className="grid grid-cols-10 gap-4">
                      {lanes[lane].map(spot => {
                        let visualClasses = "bg-slate-900 border-slate-700 hover:border-slate-500 shadow-md";
                        if (spot.callQuality) visualClasses = "animate-blink-green-neon border-green-400 bg-green-900/20";
                        else if (spot.priority) visualClasses = "animate-blink-red-neon shadow-red-500/20";
                        else if (spot.vin) visualClasses = "bg-slate-900 border-red-600 shadow-lg";

                        return (
                          <div key={spot.id} id={`spot-${spot.id}`} onClick={() => handleSpotClick(spot)}
                            className={`relative aspect-[3/4] border-2 flex flex-col p-3 cursor-pointer transition-all duration-300 rounded-2xl ${visualClasses} ${highlightedSpotId === spot.id ? 'ring-4 ring-white shadow-2xl scale-105 z-10' : ''}`}>
                             <div className="text-[10px] font-black text-white/40 mb-1 flex justify-between uppercase tracking-tighter">
                               <span>{spot.number}</span>
                               {spot.missingParts?.length > 0 && <span className="bg-orange-600 text-[8px] px-1.5 py-0.5 rounded-full text-white font-black">MISSING</span>}
                             </div>
                             {spot.vin ? (
                               <div className="flex-1 flex flex-col justify-center items-center gap-1.5">
                                  <div className="text-[12px] font-black bg-black/50 px-2 py-0.5 rounded text-white shadow-sm font-mono tracking-tighter border border-white/5">{spot.vin.slice(-6)}</div>
                                  <div className="text-[8px] font-black text-blue-300 uppercase leading-none text-center bg-blue-900/40 px-2 py-1 rounded-full border border-blue-500/20">{spot.shop}</div>
                                  {spot.observations && <div className="text-[7px] text-slate-500 truncate w-full text-center px-1 font-medium">{spot.observations}</div>}
                               </div>
                             ) : (
                               <div className="flex-1 flex items-center justify-center opacity-10"><MapPin size={24} /></div>
                             )}
                          </div>
                        );
                      })}
                   </div>
                </div>
              ))
            )}
          </div>
      </div>

      {selectedSpot && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[100] backdrop-blur-md p-4">
          <div className="bg-slate-900 border border-slate-700 p-8 rounded-[3rem] w-full max-w-xl shadow-2xl max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex justify-between items-center mb-8 border-b border-slate-800 pb-6">
              <div>
                <h3 className="text-3xl font-black tracking-tighter uppercase text-white leading-none">Spot {selectedSpot.id}</h3>
                <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.2em] mt-2">{selectedSpot.area.replace('_', ' ')} Layout Station</p>
              </div>
              <button onClick={() => setSelectedSpot(null)} className="p-2 bg-slate-800 rounded-full text-slate-400 hover:text-white transition shadow-lg"><X size={24} /></button>
            </div>
            
            <div className="space-y-8">
              <div>
                <label className="text-[10px] text-slate-500 font-black mb-2 block uppercase tracking-widest">Vehicle Identification (VIN 17)</label>
                <input disabled={isSubmitting || (selectedSpot.vin && !isManageMode)} className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-5 text-xl text-white uppercase font-mono tracking-widest outline-none focus:border-blue-500 transition-all shadow-inner" value={allocationForm.vin} onChange={e => setAllocationForm({...allocationForm, vin: e.target.value.toUpperCase()})} placeholder="ENTER VIN..." maxLength={17} />
              </div>

              <div className="grid grid-cols-2 gap-5">
                <div>
                  <label className="text-[10px] text-slate-500 font-black mb-2 block uppercase tracking-widest">Originating Shop</label>
                  <select disabled={isSubmitting} className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-5 text-white outline-none focus:border-blue-500 transition-all font-bold appearance-none shadow-inner" value={allocationForm.shop} onChange={e => setAllocationForm({...allocationForm, shop: e.target.value})}>
                      {SHOPS.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div className="flex items-end">
                   {selectedSpot.vin && (
                     <button onClick={() => setIsSwapMode(true)} className="flex-1 bg-indigo-600 hover:bg-indigo-700 h-[68px] rounded-2xl font-black text-white uppercase tracking-widest flex items-center justify-center gap-3 transition shadow-xl shadow-indigo-500/20 active:scale-95">
                       <Move size={20} /> Swap Spot
                     </button>
                   )}
                </div>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 font-black mb-2 block uppercase tracking-widest">Part Constraints (Missing)</label>
                <div className="flex gap-3 mb-4">
                  <input className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl p-4 text-sm text-white outline-none focus:border-blue-500 transition-all shadow-inner" value={newMissingPart} onChange={e => setNewMissingPart(e.target.value)} placeholder="Part description..." />
                  <button onClick={addMissingPart} className="bg-blue-600 px-6 rounded-2xl hover:bg-blue-700 transition-all shadow-lg active:scale-95"><Plus size={24}/></button>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {allocationForm.missingParts.length === 0 ? (
                    <p className="text-[10px] italic text-slate-600 font-bold uppercase tracking-widest px-2">No missing parts reported</p>
                  ) : (
                    allocationForm.missingParts.map((part, i) => (
                      <span key={i} className="bg-slate-800/80 border border-slate-700 px-4 py-2 rounded-full text-[10px] font-black flex items-center gap-3 text-slate-200 shadow-sm">
                        {part}
                        <button onClick={() => removeMissingPart(i)} className="text-red-500 hover:text-red-400 transition-colors"><Minus size={14} strokeWidth={3} /></button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div>
                <label className="text-[10px] text-slate-500 font-black mb-2 block uppercase tracking-widest">Status Observations</label>
                <textarea className="w-full bg-slate-950 border border-slate-800 rounded-2xl p-5 text-white h-32 outline-none resize-none focus:border-blue-500 transition-all shadow-inner font-medium" value={allocationForm.obs} onChange={e => setAllocationForm({...allocationForm, obs: e.target.value})} placeholder="Maintenance or repair notes..." />
              </div>

              {selectedSpot.vin && (
                <div className="grid grid-cols-2 gap-4">
                    <button onClick={handleCallQuality} disabled={isSubmitting} className={`py-5 rounded-2xl font-black text-xs uppercase tracking-widest flex flex-col items-center justify-center gap-3 border transition-all shadow-lg active:scale-95 ${selectedSpot.callQuality ? 'bg-green-600 border-green-400 text-white' : 'bg-green-600/10 border-green-600 text-green-500 hover:bg-green-600/20'}`}>
                        <Megaphone size={24}/> {selectedSpot.callQuality ? 'Call Active' : 'Quality Call'}
                    </button>
                    {canSetPriority && (
                        <button disabled={isSubmitting} onClick={() => {
                            db.updateSpot(selectedSpot.id, { priority: !selectedSpot.priority }).then(() => { loadSpots(); setSelectedSpot(null); });
                        }} className={`py-5 rounded-2xl font-black text-xs uppercase tracking-widest border transition-all shadow-lg active:scale-95 ${selectedSpot.priority ? 'bg-red-600 border-red-400 text-white' : 'bg-red-600/10 border-red-600 text-red-500 hover:bg-red-600/20'}`}>Priority</button>
                    )}
                </div>
              )}

              <div className="flex gap-4 pt-4 border-t border-slate-800">
                <button onClick={handleAllocate} disabled={isSubmitting} className="flex-1 bg-blue-600 py-5 rounded-[1.5rem] font-black text-lg shadow-xl shadow-blue-500/20 hover:bg-blue-700 transition-all flex items-center justify-center gap-3 uppercase tracking-widest active:scale-95">
                   <Save size={24} /> {selectedSpot.vin ? 'Update Data' : 'Finalize Allocation'}
                </button>
                {selectedSpot.vin && (
                  <button onClick={handleDeallocate} disabled={isSubmitting} className="bg-red-600 px-8 py-5 rounded-[1.5rem] font-black hover:bg-red-700 transition-all flex items-center justify-center shadow-xl shadow-red-500/20 active:scale-95" title="Deallocate (Desalocar)">
                    <Trash2 size={28} />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
