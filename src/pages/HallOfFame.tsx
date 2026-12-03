import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { Trophy, Target, Medal, Snowflake, Globe, ArrowLeft } from 'lucide-react';
import clsx from 'clsx';
import { getFirstName } from '../utils/formatName';

const POINTS_SYSTEM = {
    0: [5, 3, 1],
    1: [10, 7, 5, 3, 1],
    2: [20, 14, 10, 6, 3],
    3: [50, 35, 25, 15, 10],
    4: [100, 80, 60, 40, 20, 16, 12, 8],
    5: [200, 140, 100, 60, 40, 30, 20, 10, 5, 2]
};

export const HallOfFame = () => {
    const navigate = useNavigate();
    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    if (!competitors || !allEvents || !allRaces) return null;

    // 1. Top 5 Victories & Podiums (Global)
    const stats = competitors.map(c => {
        const races = allRaces.filter(r => r.competitorId === c.id && r.totalTime);
        let wins = 0;
        let podiums = 0;

        races.forEach(r => {
            const eventRaces = allRaces.filter(er => er.eventId === r.eventId && er.totalTime)
                .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

            const rank = eventRaces.findIndex(er => er.id === r.id) + 1;
            if (rank === 1) wins++;
            if (rank <= 3) podiums++;
        });

        return { ...c, wins, podiums, racesCount: races.length };
    });

    const topWins = [...stats].sort((a, b) => b.wins - a.wins || b.podiums - a.podiums).slice(0, 5);
    const topPodiums = [...stats].sort((a, b) => b.podiums - a.podiums || b.wins - a.wins).slice(0, 5);

    // 2. Shooting Stats
    const shootingStats = stats.map(c => {
        const races = allRaces.filter(r => r.competitorId === c.id && r.totalTime);
        if (races.length === 0) return null;

        let pShots = 0, pHits = 0;
        let sShots = 0, sHits = 0;

        races.forEach(r => {
            const event = allEvents.find(e => e.id === r.eventId);
            if (!event) return;

            if (event.type === 'individual') {
                pShots += 10;
                pHits += (10 - ((r.shooting1?.errors || 0) + (r.shooting2?.errors || 0)));
                sShots += 10;
                sHits += (10 - ((r.shooting3?.errors || 0) + (r.shooting4?.errors || 0)));
            } else {
                pShots += 5;
                pHits += (5 - (r.shooting1?.errors || 0));
                sShots += 5;
                sHits += (5 - (r.shooting2?.errors || 0));
            }
        });

        const proneAcc = pShots > 0 ? (pHits / pShots) * 100 : 0;
        const standAcc = sShots > 0 ? (sHits / sShots) * 100 : 0;
        const totalAcc = (pShots + sShots) > 0 ? ((pHits + sHits) / (pShots + sShots)) * 100 : 0;

        return { ...c, proneAcc, standAcc, totalAcc, totalShots: pShots + sShots };
    }).filter(s => s !== null && s.totalShots >= 20);

    const topProne = [...shootingStats].sort((a, b) => b!.proneAcc - a!.proneAcc).slice(0, 5);
    const topStand = [...shootingStats].sort((a, b) => b!.standAcc - a!.standAcc).slice(0, 5);
    const topTotal = [...shootingStats].sort((a, b) => b!.totalAcc - a!.totalAcc).slice(0, 5);

    // 3. Best Laps by Discipline and Location
    const getLapRecords = (type: string, locationFilter?: string) => {
        const records: any[] = [];
        allRaces.filter(r => r.mode === type && r.splits).forEach(r => {
            const s = r.splits;
            const competitor = competitors.find(c => c.id === r.competitorId);
            const event = allEvents.find(e => e.id === r.eventId);
            if (!competitor || !event) return;

            if (locationFilter && event.location !== locationFilter) return;

            const laps = [
                s.lap1 ? ((s.lap1 > 1000000000000 === (s.start || 0) > 1000000000000) ? s.lap1 - (s.start || 0) : s.lap1) : 0,
                s.lap2 && s.shoot1 ? s.lap2 - s.shoot1 : 0,
                s.lap3 && s.shoot2 ? s.lap3 - s.shoot2 : 0,
                s.lap4 && s.shoot3 ? s.lap4 - s.shoot3 : 0,
                s.finish && s.shoot4 ? s.finish - s.shoot4 : 0
            ].filter(l => l > 0);

            laps.forEach(l => {
                records.push({ time: l, competitor, event });
            });
        });
        return records.sort((a, b) => a.time - b.time).slice(0, 5);
    };

    const recordsSprintFeuch = getLapRecords('sprint', 'Feucherolles');
    const recordsIndivFeuch = getLapRecords('individual', 'Feucherolles');
    const recordsSprintHome = getLapRecords('sprint', 'Le Home');
    const recordsSprintMeribel = getLapRecords('sprint', 'Meribel');

    // 4. Past Winners
    const years = Array.from(new Set(allEvents.map(e => new Date(e.date).getFullYear()))).sort((a, b) => b - a);
    const currentYear = new Date().getFullYear();
    const pastYearWinners = years.filter(y => y < currentYear).map(year => {
        const yearEvents = allEvents.filter(e => new Date(e.date).getFullYear() === year);
        const yearEventIds = yearEvents.map(e => e.id);
        const yearRaces = allRaces.filter(r => yearEventIds.includes(r.eventId) && r.totalTime);

        const yearStandings = competitors.map(c => {
            let points = 0;
            yearEvents.forEach(e => {
                const eventRaces = yearRaces.filter(r => r.eventId === e.id).sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
                const rank = eventRaces.findIndex(r => r.competitorId === c.id) + 1;
                if (rank > 0) {
                    const scale = POINTS_SYSTEM[e.level as keyof typeof POINTS_SYSTEM] || [];
                    let p = scale[rank - 1] || 0;
                    if (e.type === 'individual') p = Math.ceil(p * 1.5);
                    points += p;
                }
            });
            return { ...c, points };
        }).sort((a, b) => b.points - a.points);

        return { year, winner: yearStandings[0] };
    }).filter(y => y.winner && y.winner.points > 0);

    return (
        <div className="space-y-12 pb-20 pt-8">
            {/* Header */}
            <div className="flex items-center gap-6">
                <button
                    onClick={() => navigate(-1)}
                    className="p-3 hover:bg-white/10 rounded-2xl transition-all border border-white/5 shadow-lg group"
                >
                    <ArrowLeft className="w-6 h-6 text-slate-400 group-hover:text-white" />
                </button>
                <div>
                    <h1 className="text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 via-yellow-500 to-amber-600 flex items-center gap-4">
                        <Trophy className="w-12 h-12 text-yellow-500" />
                        Palmarès & Records
                    </h1>
                    <p className="text-slate-400 mt-2 text-lg">Le panthéon du biathlon - Toutes compétitions confondues</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <RecordSection title="Course aux Victoires" icon={<CrownIcon className="text-yellow-500" />}>
                    {topWins.map((c, idx) => (
                        <RecordRow key={c.id} rank={idx + 1} name={getFirstName(c.name)} value={`${c.wins} victoires`} subValue={`${c.podiums} podiums`} onClick={() => navigate(`/competitors/${c.id}`)} />
                    ))}
                </RecordSection>

                <RecordSection title="Maîtres du Podium" icon={<Medal className="text-slate-300" />}>
                    {topPodiums.map((c, idx) => (
                        <RecordRow key={c.id} rank={idx + 1} name={getFirstName(c.name)} value={`${c.podiums} podiums`} subValue={`${c.wins} victoires`} onClick={() => navigate(`/competitors/${c.id}`)} />
                    ))}
                </RecordSection>
            </div>

            {/* Shooting Records */}
            <div className="space-y-6">
                <h2 className="text-2xl font-bold flex items-center gap-3">
                    <Target className="w-6 h-6 text-emerald-500" />
                    Records au Pas de Tir
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <ShootingColumn title="Précision Couché" data={topProne} type="prone" navigate={navigate} />
                    <ShootingColumn title="Précision Debout" data={topStand} type="stand" navigate={navigate} />
                    <ShootingColumn title="Précision Totale" data={topTotal} type="total" navigate={navigate} />
                </div>
            </div>

            {/* Lap Records */}
            <div className="space-y-8">
                <h2 className="text-2xl font-bold flex items-center gap-3">
                    <Snowflake className="w-6 h-6 text-cyan-400" />
                    Records du Tour (Speed)
                </h2>

                <div className="space-y-4">
                    <h3 className="text-lg font-bold text-slate-400 uppercase tracking-widest border-l-4 border-cyan-500 pl-3">Feucherolles</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <LapColumn title="Sprint" data={recordsSprintFeuch} navigate={navigate} />
                        <LapColumn title="Individuel" data={recordsIndivFeuch} navigate={navigate} />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <div className="space-y-4">
                        <h3 className="text-lg font-bold text-slate-400 uppercase tracking-widest border-l-4 border-emerald-500 pl-3">Le Home</h3>
                        <LapColumn title="Sprint" data={recordsSprintHome} color="emerald" navigate={navigate} />
                    </div>
                    <div className="space-y-4">
                        <h3 className="text-lg font-bold text-slate-400 uppercase tracking-widest border-l-4 border-purple-500 pl-3">Méribel</h3>
                        <LapColumn title="Sprint" data={recordsSprintMeribel} color="purple" navigate={navigate} />
                    </div>
                </div>
            </div>

            {/* Past Winners */}
            <div className="space-y-6">
                <h2 className="text-2xl font-bold flex items-center gap-3">
                    <Globe className="w-6 h-6 text-indigo-400" />
                    Vainqueurs du Gros Globe (Par Année)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {pastYearWinners.map(y => (
                        <div
                            key={y.year}
                            onClick={() => navigate(`/competitors/${y.winner.id}?tab=palmares`)}
                            className="glass-panel p-6 rounded-2xl relative overflow-hidden group hover:scale-105 transition-all cursor-pointer border border-white/5 bg-white/5"
                        >
                            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-yellow-500">
                                <Trophy className="w-16 h-16" />
                            </div>
                            <div className="text-3xl font-black text-slate-700 mb-1">{y.year}</div>
                            <div className="text-xl font-bold text-yellow-500">{getFirstName(y.winner.name)}</div>
                            <div className="text-sm text-slate-400 font-medium">{y.winner.points} points</div>
                        </div>
                    ))}
                    {pastYearWinners.length === 0 && (
                        <div className="col-span-full py-12 glass-panel rounded-2xl text-center text-slate-500 italic border border-white/5">
                            Aucune saison complète terminée pour le moment.
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

const RecordSection = ({ title, icon, children }: any) => (
    <div className="glass-panel p-6 rounded-3xl border border-white/5 relative overflow-hidden bg-white/5">
        <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-white/5 rounded-xl">{icon}</div>
            <h3 className="text-xl font-bold">{title}</h3>
        </div>
        <div className="space-y-3">
            {children}
        </div>
    </div>
);

const RecordRow = ({ rank, name, value, subValue, onClick }: any) => (
    <div
        onClick={onClick}
        className="flex items-center justify-between p-4 rounded-2xl bg-white/5 hover:bg-white/10 transition-all group border border-white/5 cursor-pointer"
    >
        <div className="flex items-center gap-4">
            <div className={clsx(
                "w-10 h-10 rounded-full flex items-center justify-center font-black text-lg shadow-inner",
                rank === 1 ? "bg-yellow-500 text-white" : "bg-white/10 text-slate-400"
            )}>
                {rank}
            </div>
            <div>
                <div className="font-bold text-slate-100 group-hover:text-blue-400 transition-colors uppercase tracking-wide">{name}</div>
                <div className="text-xs text-slate-500 font-bold uppercase">{subValue}</div>
            </div>
        </div>
        <div className="text-right">
            <div className="text-xl font-black text-white">{value}</div>
        </div>
    </div>
);

const ShootingColumn = ({ title, data, type, navigate }: any) => (
    <div className="glass-panel p-4 rounded-2xl border-t-2 border-t-emerald-500 bg-emerald-500/5 border border-white/5">
        <h4 className="text-center font-bold text-slate-300 mb-4">{title}</h4>
        <div className="space-y-2">
            {data.map((c: any, idx: number) => (
                <div
                    key={c.id}
                    onClick={() => navigate(`/competitors/${c.id}`)}
                    className="flex items-center justify-between p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-sm border border-white/5 cursor-pointer"
                >
                    <span className="text-slate-400 font-bold w-4">{idx + 1}</span>
                    <span className="flex-1 font-medium px-2 uppercase text-xs hover:text-emerald-300 transition-colors">{getFirstName(c.name)}</span>
                    <span className="font-black text-emerald-400">
                        {type === 'prone' ? c.proneAcc.toFixed(1) : type === 'stand' ? c.standAcc.toFixed(1) : c.totalAcc.toFixed(1)}%
                    </span>
                </div>
            ))}
        </div>
    </div>
);

const LapColumn = ({ title, data, color = 'cyan', navigate }: any) => (
    <div className={clsx(
        "glass-panel p-4 rounded-2xl border-t-2 border border-white/5",
        color === 'cyan' ? "border-t-cyan-500 bg-cyan-500/5" :
            color === 'emerald' ? "border-t-emerald-500 bg-emerald-500/5" :
                "border-t-purple-500 bg-purple-500/5"
    )}>
        <h4 className="text-center font-bold text-slate-300 mb-4">{title}</h4>
        <div className="space-y-2 text-xs">
            {data.map((r: any, idx: number) => (
                <div
                    key={idx}
                    onClick={() => navigate(`/competitors/${r.competitor.id}`)}
                    className="flex items-center justify-between p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors border border-white/5 cursor-pointer"
                >
                    <span className="text-slate-400 font-bold w-4">{idx + 1}</span>
                    <span className="flex-1 font-bold px-2 uppercase hover:text-white transition-colors">{getFirstName(r.competitor.name)}</span>
                    <span className={clsx(
                        "font-mono font-black",
                        color === 'cyan' ? "text-cyan-400" :
                            color === 'emerald' ? "text-emerald-400" :
                                "text-purple-400"
                    )}>
                        {new Date(r.time).toISOString().slice(14, 21)}
                    </span>
                </div>
            ))}
            {data.length === 0 && <div className="text-center py-2 text-slate-600 italic">Aucun record</div>}
        </div>
    </div>
);

const CrownIcon = (props: any) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14" /></svg>
);
