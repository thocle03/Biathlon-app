import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { MapPin, Mountain, Home, Globe, Trophy, Calendar, Timer, ArrowRight } from 'lucide-react';
import { db } from '../db/db';
import { useLocation, type LocationType } from '../context/LocationContext';
import { getFirstName } from '../utils/formatName';
import clsx from 'clsx';

const formatClock = (ms?: number | null) => {
    if (!ms || ms <= 0 || !isFinite(ms)) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0
        ? `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`
        : `${secs}.${tenths}s`;
};

export const SelectLocation = () => {
    const navigate = useNavigate();
    const { setLocation, location: currentLocation } = useLocation();

    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());
    const competitors = useLiveQuery(() => db.competitors.toArray());

    const locations: { id: LocationType; label: string; subtitle: string; icon: React.ElementType; color: string; glow: string }[] = [
        { id: 'Feucherolles', label: 'Feucherolles', subtitle: 'Circuit historique & étapes principales', icon: MapPin, color: 'from-blue-500 to-cyan-400', glow: 'bg-blue-500/20' },
        { id: 'Meribel', label: 'Meribel', subtitle: 'Étapes alpines & poursuites', icon: Mountain, color: 'from-purple-500 to-pink-400', glow: 'bg-purple-500/20' },
        { id: 'Le Home', label: 'Le Home', subtitle: 'Parcours rapide & sessions spéciales', icon: Home, color: 'from-emerald-500 to-green-400', glow: 'bg-emerald-500/20' },
        { id: 'Autres', label: 'Autres', subtitle: 'Lieux ponctuels & compétitions invitées', icon: Globe, color: 'from-orange-500 to-yellow-400', glow: 'bg-orange-500/20' },
    ];

    const siteStatsMap = useMemo(() => {
        const result = new Map<string, {
            eventsCount: number;
            startsCount: number;
            lastEventName: string | null;
            lastEventDate: Date | null;
            lastWinnerName: string | null;
            recordTime: number | null;
            recordHolder: string | null;
            recordType: string | null;
        }>();

        if (!allEvents || !allRaces || !competitors) return result;
        const compMap = new Map(competitors.map(c => [c.id!, c.name]));

        for (const loc of ['Feucherolles', 'Meribel', 'Le Home', 'Autres']) {
            const locEvents = allEvents
                .filter(e => (e.location || 'Feucherolles') === loc)
                .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

            const locEvIds = new Set(locEvents.map(e => e.id));
            const locRaces = allRaces.filter(r => locEvIds.has(r.eventId) && r.totalTime !== undefined && r.totalTime > 0);

            let lastEventName: string | null = null;
            let lastEventDate: Date | null = null;
            let lastWinnerName: string | null = null;

            for (const ev of locEvents) {
                const evRaces = locRaces
                    .filter(r => r.eventId === ev.id)
                    .sort((a, b) => (ev.type === 'relay' ? (a.rank || 99) - (b.rank || 99) : (a.totalTime || 0) - (b.totalTime || 0)));
                if (evRaces.length > 0) {
                    lastEventName = ev.name;
                    lastEventDate = new Date(ev.date);
                    lastWinnerName = getFirstName(compMap.get(evRaces[0].competitorId));
                    break;
                }
            }

            // Fastest non-relay sprint/race record on this site (prefer sprint if available, else fastest non-relay)
            const sprintEvIds = new Set(locEvents.filter(e => !e.type || e.type === 'sprint').map(e => e.id));
            const sprintRaces = locRaces.filter(r => sprintEvIds.has(r.eventId)).sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
            const nonRelayEvIds = new Set(locEvents.filter(e => e.type !== 'relay').map(e => e.id));
            const nonRelayRaces = locRaces.filter(r => nonRelayEvIds.has(r.eventId)).sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

            const bestRace = sprintRaces[0] || nonRelayRaces[0] || null;
            const recordType = sprintRaces[0] ? 'Sprint' : bestRace ? (locEvents.find(e => e.id === bestRace.eventId)?.type || 'Course') : null;

            result.set(loc, {
                eventsCount: locEvents.length,
                startsCount: locRaces.length,
                lastEventName,
                lastEventDate,
                lastWinnerName,
                recordTime: bestRace?.totalTime ?? null,
                recordHolder: bestRace ? getFirstName(compMap.get(bestRace.competitorId)) : null,
                recordType,
            });
        }

        return result;
    }, [allEvents, allRaces, competitors]);

    const handleSelect = (loc: LocationType) => {
        setLocation(loc);
        navigate('/');
    };

    return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-center p-6 sm:p-10 bg-[url('/biathlon_bg.png')] bg-cover bg-center relative">
            <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-md" />

            <div className="relative z-10 w-full max-w-5xl space-y-10">
                <div className="text-center space-y-3">
                    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-black uppercase tracking-wider">
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Circuit BiathlonPro</span>
                    </div>
                    <h1 className="text-4xl sm:text-5xl font-black bg-clip-text text-transparent bg-gradient-to-r from-white via-blue-100 to-cyan-300">
                        Sélection du Parcours
                    </h1>
                    <p className="text-slate-400 text-base sm:text-lg max-w-2xl mx-auto">
                        Choisissez le lieu de compétition pour explorer ses classements, événements et records
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {locations.map((loc) => {
                        const Icon = loc.icon;
                        const isSelected = currentLocation === loc.id;
                        const st = siteStatsMap.get(loc.id);

                        return (
                            <button
                                key={loc.id}
                                onClick={() => handleSelect(loc.id)}
                                className={clsx(
                                    "group relative p-7 rounded-3xl border transition-all duration-300 hover:-translate-y-1 text-left overflow-hidden flex flex-col justify-between gap-5",
                                    isSelected
                                        ? "bg-slate-900/90 border-blue-400/60 shadow-2xl shadow-blue-500/15"
                                        : "bg-slate-900/65 border-white/10 hover:bg-slate-900/85 hover:border-white/20 shadow-xl"
                                )}
                            >
                                <div className={clsx("pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full blur-3xl opacity-60 group-hover:opacity-100 transition-opacity", loc.glow)} />

                                {/* Top Identity */}
                                <div className="relative flex items-start justify-between gap-4">
                                    <div className="flex items-center gap-4">
                                        <div className={clsx(
                                            "w-14 h-14 rounded-2xl flex items-center justify-center transition-transform duration-300 group-hover:scale-110 bg-gradient-to-br shadow-lg shrink-0",
                                            loc.color
                                        )}>
                                            <Icon className="w-7 h-7 text-white" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h3 className="text-2xl font-black text-white">{loc.label}</h3>
                                                {isSelected && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                                        Actif
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-slate-400 mt-0.5">{loc.subtitle}</p>
                                        </div>
                                    </div>

                                    <ArrowRight className="w-5 h-5 text-slate-500 group-hover:text-white group-hover:translate-x-1 transition-all shrink-0 mt-1" />
                                </div>

                                {/* Live Site Info Strip */}
                                {st && st.eventsCount > 0 ? (
                                    <div className="relative space-y-2.5 pt-3 border-t border-white/10">
                                        <div className="grid grid-cols-2 gap-2.5">
                                            <div className="p-3 rounded-2xl bg-black/30 border border-white/5">
                                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                                    <Trophy className="w-3 h-3 text-yellow-400" />
                                                    Dernier vainqueur
                                                </div>
                                                <div className="font-bold text-white text-sm mt-1 truncate">
                                                    {st.lastWinnerName || '—'}
                                                </div>
                                                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                                    {st.lastEventDate
                                                        ? st.lastEventDate.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })
                                                        : '—'}
                                                </div>
                                            </div>

                                            <div className="p-3 rounded-2xl bg-black/30 border border-white/5">
                                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                                    <Timer className="w-3 h-3 text-cyan-400" />
                                                    Record {st.recordType || ''}
                                                </div>
                                                <div className="font-mono font-black text-cyan-300 text-sm mt-1">
                                                    {formatClock(st.recordTime)}
                                                </div>
                                                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                                    {st.recordHolder || '—'}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                                            <span className="inline-flex items-center gap-1.5">
                                                <Calendar className="w-3.5 h-3.5 text-blue-400" />
                                                <strong className="text-white">{st.eventsCount}</strong> événement{st.eventsCount > 1 ? 's' : ''}
                                            </span>
                                            <span>
                                                <strong className="text-white">{st.startsCount}</strong> départ{st.startsCount > 1 ? 's' : ''} enregistré{st.startsCount > 1 ? 's' : ''}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="relative pt-3 border-t border-white/10 text-xs text-slate-500 italic flex items-center justify-between">
                                        <span>Aucun événement enregistré sur ce parcours</span>
                                        <span className="text-slate-400 font-semibold not-italic">Ouvrir →</span>
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
