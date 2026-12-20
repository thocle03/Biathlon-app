import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
    Download,
    Upload,
    AlertTriangle,
    Database,
    CheckCircle2,
    Sparkles,
    FileJson,
    Calendar,
    Crosshair,
    Users,
    Clock,
    PlusCircle,
    Pencil,
    Trash2,
    ArrowUpRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import {
    buildSnapshotFromState,
    computeExportDiff,
    exportDatabaseJson,
    readLastExportSnapshot,
    saveLastExportSnapshot,
    type ExportSnapshot,
} from '../utils/exportSnapshot';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

function formatDateTimeFr(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

export const Settings = () => {
    const navigate = useNavigate();
    const [importing, setImporting] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [lastSnapshot, setLastSnapshot] = useState<ExportSnapshot | null>(() => readLastExportSnapshot());

    const competitors = useLiveQuery(() => db.competitors.toArray());
    const events = useLiveQuery(() => db.events.toArray());
    const races = useLiveQuery(() => db.races.toArray());
    const shootingContests = useLiveQuery(() => db.shootingContests.toArray());
    const shootingMatches = useLiveQuery(() => db.shootingMatches.toArray());

    useEffect(() => {
        const onSync = () => setLastSnapshot(readLastExportSnapshot());
        window.addEventListener('biathlon-export-snapshot-updated', onSync);
        window.addEventListener('storage', onSync);
        return () => {
            window.removeEventListener('biathlon-export-snapshot-updated', onSync);
            window.removeEventListener('storage', onSync);
        };
    }, []);

    const diff = useMemo(() => {
        if (!competitors || !events || !races || !shootingContests || !shootingMatches) return null;
        return computeExportDiff(
            { competitors, events, races, shootingContests, shootingMatches },
            lastSnapshot
        );
    }, [competitors, events, races, shootingContests, shootingMatches, lastSnapshot]);

    const handleDirectInitialDataExport = async () => {
        setExporting(true);
        try {
            const prevNewEvents = diff?.eventChanges.filter(e => e.kind === 'new').length || 0;
            const prevUpdatedEvents = diff?.eventChanges.filter(e => e.kind === 'updated').length || 0;
            const prevContests = diff?.contestChanges.length || 0;

            const newSnap = await exportDatabaseJson('initialData');
            setLastSnapshot(newSnap);

            const parts: string[] = [];
            if (prevNewEvents > 0) parts.push(`+${prevNewEvents} év.`);
            if (prevUpdatedEvents > 0) parts.push(`${prevUpdatedEvents} év. MAJ`);
            if (prevContests > 0) parts.push(`${prevContests} concours tir`);

            toast.success(
                parts.length > 0
                    ? `initialData.json téléchargé (${parts.join(' · ')}) !`
                    : 'initialData.json téléchargé et synchronisé !'
            );
        } catch (error) {
            console.error(error);
            toast.error("Erreur lors de l'export de initialData.json");
        } finally {
            setExporting(false);
        }
    };

    const handleDatedBackupExport = async () => {
        try {
            await exportDatabaseJson('datedBackup');
            toast.success('Sauvegarde datée téléchargée !');
        } catch (error) {
            console.error(error);
            toast.error("Erreur lors de l'export");
        }
    };

    const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!confirm("ATTENTION : Cette action va ÉCRASER toutes les données actuelles. Êtes-vous sûr ?")) {
            e.target.value = '';
            return;
        }

        setImporting(true);
        const reader = new FileReader();

        reader.onload = async (event) => {
            try {
                const json = event.target?.result as string;
                const data = JSON.parse(json);

                if (!data.competitors || !data.events || !data.races) {
                    throw new Error('Format invalide');
                }

                const restoredEvents = data.events.map((ev: any) => ({ ...ev, date: new Date(ev.date) }));
                const restoredContests = Array.isArray(data.shootingContests)
                    ? data.shootingContests.map((c: any) => ({ ...c, date: new Date(c.date) }))
                    : [];
                const restoredMatches = Array.isArray(data.shootingMatches) ? data.shootingMatches : [];

                await db.transaction('rw', [db.competitors, db.events, db.races, db.shootingContests, db.shootingMatches], async () => {
                    await db.competitors.clear();
                    await db.events.clear();
                    await db.races.clear();
                    await db.shootingContests.clear();
                    await db.shootingMatches.clear();

                    await db.competitors.bulkAdd(data.competitors);
                    await db.events.bulkAdd(restoredEvents);
                    await db.races.bulkAdd(data.races);
                    if (restoredContests.length > 0) {
                        await db.shootingContests.bulkAdd(restoredContests);
                    }
                    if (restoredMatches.length > 0) {
                        await db.shootingMatches.bulkAdd(restoredMatches);
                    }
                });

                // Mark imported file as the fresh baseline so future edits show accurately
                const freshState = {
                    competitors: await db.competitors.toArray(),
                    events: await db.events.toArray(),
                    races: await db.races.toArray(),
                    shootingContests: await db.shootingContests.toArray(),
                    shootingMatches: await db.shootingMatches.toArray(),
                };
                saveLastExportSnapshot(buildSnapshotFromState(freshState));

                toast.success('Données restaurées avec succès !');
                window.location.reload();
            } catch (error) {
                console.error(error);
                toast.error('Erreur: Fichier invalide ou corrompu');
            } finally {
                setImporting(false);
                e.target.value = '';
            }
        };

        reader.readAsText(file);
    };

    const handleReset = async () => {
        if (!confirm("⚠️ DANGER : Voulez-vous vraiment TOUT effacer ? Cette action est irréversible.")) return;

        try {
            await db.transaction('rw', [db.competitors, db.events, db.races, db.shootingContests, db.shootingMatches], async () => {
                await db.competitors.clear();
                await db.events.clear();
                await db.races.clear();
                await db.shootingContests.clear();
                await db.shootingMatches.clear();
            });
            toast.success('Base de données réinitialisée');
            window.location.reload();
        } catch {
            toast.error('Erreur lors de la réinitialisation');
        }
    };

    const newEventsCount = diff ? diff.eventChanges.filter(e => e.kind === 'new').length : 0;
    const updatedEventsCount = diff ? diff.eventChanges.filter(e => e.kind === 'updated').length : 0;
    const newContestsCount = diff ? diff.contestChanges.filter(c => c.kind === 'new').length : 0;
    const updatedContestsCount = diff ? diff.contestChanges.filter(c => c.kind === 'updated').length : 0;

    return (
        <div className="space-y-8 max-w-5xl mx-auto pb-10">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                    <h1 className="text-3xl font-black text-white">Paramètres &amp; Export</h1>
                    <p className="text-sm text-slate-400 mt-1">
                        Export direct de <code className="text-cyan-300 font-mono">initialData.json</code> vers Biathlon-Online, suivi des nouveautés et restauration.
                    </p>
                </div>
                {diff && (
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-400">
                        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                            {diff.totals.events} év. · {diff.totals.races} courses
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                            {diff.totals.shootingContests} concours tir
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
                            {diff.totals.competitors} athlètes
                        </span>
                    </div>
                )}
            </div>

            {/* HERO: DIRECT initialData.json EXPORT + CHANGELOG SINCE LAST EXPORT */}
            <section className="relative overflow-hidden rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-slate-900/95 via-cyan-950/25 to-slate-900/95 p-6 sm:p-7 shadow-2xl space-y-6">
                <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-cyan-500/15 blur-3xl" />

                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                        <div className="p-3 rounded-2xl bg-gradient-to-br from-cyan-500/25 to-blue-600/25 border border-cyan-400/35 text-cyan-300 shrink-0">
                            <FileJson className="w-7 h-7" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="text-xl sm:text-2xl font-black text-white">
                                    Export direct <code className="text-cyan-300 font-mono">initialData.json</code>
                                </h2>
                                {diff && (
                                    !diff.hasBaseline ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-200 text-[11px] font-black uppercase tracking-wider">
                                            <Sparkles className="w-3 h-3" />
                                            Premier export
                                        </span>
                                    ) : diff.hasChanges ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/45 text-amber-200 text-[11px] font-black uppercase tracking-wider">
                                            <Sparkles className="w-3 h-3" />
                                            {diff.totalChangesCount} nouveauté{diff.totalChangesCount > 1 ? 's' : ''} à exporter
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                                            <CheckCircle2 className="w-3 h-3" />
                                            À jour
                                        </span>
                                    )
                                )}
                            </div>
                            <p className="text-xs sm:text-sm text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span>Télécharge directement le fichier prêt à remplacer dans <code className="text-slate-200 font-mono">src/data/initialData.json</code> sans renommer.</span>
                            </p>
                            {diff?.lastExportedAt && (
                                <div className="inline-flex items-center gap-1.5 text-xs text-slate-400 mt-1.5 font-mono">
                                    <Clock className="w-3.5 h-3.5 text-cyan-400" />
                                    <span>Dernier export : {formatDateTimeFr(diff.lastExportedAt)}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                        <button
                            type="button"
                            onClick={handleDirectInitialDataExport}
                            disabled={exporting}
                            className="px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black text-sm shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                        >
                            <Download className="w-4 h-4" />
                            <span>{exporting ? 'Export...' : 'Exporter initialData.json'}</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleDatedBackupExport}
                            className="px-4 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            title="Télécharger une copie datée sans modifier le suivi de synchronisation"
                        >
                            <Download className="w-3.5 h-3.5 text-slate-400" />
                            <span>Copie datée</span>
                        </button>
                    </div>
                </div>

                {/* RECAP DES NOUVEAUTÉS DEPUIS LE DERNIER EXPORT */}
                {diff && (
                    <div className="relative rounded-2xl bg-slate-950/65 border border-white/10 p-4 sm:p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                                Récapitulatif des nouveautés depuis le dernier export
                            </h3>
                            {diff.hasBaseline && diff.hasChanges && (
                                <span className="text-[11px] font-mono text-amber-300 font-bold">
                                    Non encore exporté
                                </span>
                            )}
                        </div>

                        {!diff.hasBaseline ? (
                            <div className="space-y-3">
                                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                                    Aucun point de référence enregistré pour l&apos;instant. Dès ton premier clic sur{' '}
                                    <strong className="text-cyan-300">Exporter initialData.json</strong>, l&apos;application mémorisera l&apos;état exact de ta base et listera automatiquement chaque nouvelle course, modification ou concours de tir ajouté ensuite.
                                </p>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center font-mono">
                                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                                        <div className="text-lg font-black text-white">{diff.totals.events}</div>
                                        <div className="text-[10px] font-sans text-slate-400">Événements</div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                                        <div className="text-lg font-black text-cyan-300">{diff.totals.races}</div>
                                        <div className="text-[10px] font-sans text-slate-400">Courses / Chronos</div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                                        <div className="text-lg font-black text-amber-300">{diff.totals.shootingContests}</div>
                                        <div className="text-[10px] font-sans text-slate-400">Concours de Tir</div>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10">
                                        <div className="text-lg font-black text-emerald-300">{diff.totals.competitors}</div>
                                        <div className="text-[10px] font-sans text-slate-400">Athlètes</div>
                                    </div>
                                </div>
                            </div>
                        ) : !diff.hasChanges ? (
                            <div className="flex items-center gap-3 py-3 px-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-200 text-sm">
                                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                                <span>
                                    Aucune modification détectée depuis le dernier export — ton <code className="font-mono text-white">initialData.json</code> contient déjà toutes tes données actuelles.
                                </span>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {/* Quick Delta Pills */}
                                <div className="flex flex-wrap gap-2 text-xs font-bold">
                                    {newEventsCount > 0 && (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                                            <PlusCircle className="w-3.5 h-3.5" />
                                            +{newEventsCount} nouvel{newEventsCount > 1 ? 's' : ''} événement{newEventsCount > 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {updatedEventsCount > 0 && (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300">
                                            <Pencil className="w-3.5 h-3.5" />
                                            {updatedEventsCount} événement{updatedEventsCount > 1 ? 's' : ''} modifié{updatedEventsCount > 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {(diff.addedRacesCount > 0 || diff.modifiedRacesCount > 0) && (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-blue-500/15 border border-blue-400/35 text-blue-200 font-mono">
                                            {diff.addedRacesCount > 0 ? `+${diff.addedRacesCount} chrono${diff.addedRacesCount > 1 ? 's' : ''}` : ''}
                                            {diff.addedRacesCount > 0 && diff.modifiedRacesCount > 0 ? ' · ' : ''}
                                            {diff.modifiedRacesCount > 0 ? `${diff.modifiedRacesCount} modifié${diff.modifiedRacesCount > 1 ? 's' : ''}` : ''}
                                        </span>
                                    )}
                                    {(newContestsCount > 0 || updatedContestsCount > 0) && (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300">
                                            <Crosshair className="w-3.5 h-3.5" />
                                            {newContestsCount > 0 ? `+${newContestsCount} concours tir` : ''}
                                            {newContestsCount > 0 && updatedContestsCount > 0 ? ' · ' : ''}
                                            {updatedContestsCount > 0 ? `${updatedContestsCount} concours MAJ` : ''}
                                        </span>
                                    )}
                                    {(diff.addedCompetitors.length > 0 || diff.updatedCompetitors.length > 0) && (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-violet-500/15 border border-violet-400/35 text-violet-200">
                                            <Users className="w-3.5 h-3.5" />
                                            {diff.addedCompetitors.length > 0 ? `+${diff.addedCompetitors.length} athlète${diff.addedCompetitors.length > 1 ? 's' : ''}` : ''}
                                            {diff.addedCompetitors.length > 0 && diff.updatedCompetitors.length > 0 ? ' · ' : ''}
                                            {diff.updatedCompetitors.length > 0 ? `${diff.updatedCompetitors.length} renommé${diff.updatedCompetitors.length > 1 ? 's' : ''}` : ''}
                                        </span>
                                    )}
                                    {(diff.removedEventsCount > 0 || diff.removedRacesCount > 0 || diff.removedContestsCount > 0 || diff.removedCompetitorsCount > 0) && (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-500/15 border border-rose-400/35 text-rose-300">
                                            <Trash2 className="w-3.5 h-3.5" />
                                            {[
                                                diff.removedEventsCount > 0 ? `-${diff.removedEventsCount} év.` : '',
                                                diff.removedRacesCount > 0 ? `-${diff.removedRacesCount} course(s)` : '',
                                                diff.removedContestsCount > 0 ? `-${diff.removedContestsCount} concours` : '',
                                                diff.removedCompetitorsCount > 0 ? `-${diff.removedCompetitorsCount} athlète(s)` : '',
                                            ].filter(Boolean).join(' · ')}
                                        </span>
                                    )}
                                </div>

                                {/* Detailed Named List of Changed Items */}
                                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                    {diff.eventChanges.map(ev => (
                                        <button
                                            key={`ev-${ev.id}`}
                                            type="button"
                                            onClick={() => navigate(`/events/${ev.id}`)}
                                            className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-left transition-colors cursor-pointer group"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span className={clsx(
                                                    'px-2 py-0.5 rounded-md text-[10px] font-black uppercase shrink-0',
                                                    ev.kind === 'new'
                                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                                        : 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                                                )}>
                                                    {ev.kind === 'new' ? 'Nouveau' : 'Modifié'}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                                                        {ev.name}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                                                        <Calendar className="w-3 h-3 shrink-0" />
                                                        <span>{ev.date.toLocaleDateString('fr-FR')}</span>
                                                        <span>·</span>
                                                        <span>{DISCIPLINE_LABELS[ev.type] || ev.type}</span>
                                                        <span>·</span>
                                                        <span>{ev.location}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-slate-300">
                                                <span>
                                                    {ev.kind === 'new'
                                                        ? `${ev.raceCount} course${ev.raceCount > 1 ? 's' : ''}`
                                                        : [
                                                            ev.addedRaces > 0 ? `+${ev.addedRaces}` : '',
                                                            ev.modifiedRaces > 0 ? `${ev.modifiedRaces} MAJ` : '',
                                                        ].filter(Boolean).join(' · ') || 'Infos MAJ'}
                                                </span>
                                                <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-300" />
                                            </div>
                                        </button>
                                    ))}

                                    {diff.contestChanges.map(sc => (
                                        <button
                                            key={`sc-${sc.id}`}
                                            type="button"
                                            onClick={() => navigate(`/shooting/${sc.id}`)}
                                            className="w-full flex items-center justify-between gap-3 p-2.5 rounded-xl bg-amber-500/[0.05] hover:bg-amber-500/[0.1] border border-amber-400/20 text-left transition-colors cursor-pointer group"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span className={clsx(
                                                    'px-2 py-0.5 rounded-md text-[10px] font-black uppercase shrink-0',
                                                    sc.kind === 'new'
                                                        ? 'bg-amber-500/25 text-amber-200 border border-amber-400/40'
                                                        : 'bg-orange-500/20 text-orange-300 border border-orange-400/35'
                                                )}>
                                                    {sc.kind === 'new' ? 'Concours Tir' : 'Tir MAJ'}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="text-sm font-bold text-white truncate group-hover:text-amber-300 transition-colors">
                                                        {sc.name}
                                                    </div>
                                                    <div className="text-[11px] text-slate-400">
                                                        {sc.date.toLocaleDateString('fr-FR')} · {sc.weapon === 'pistol' ? 'Pistolet' : 'Carabine'}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono text-amber-200">
                                                <span>
                                                    {sc.kind === 'new'
                                                        ? `${sc.matchCount} match${sc.matchCount > 1 ? 's' : ''}`
                                                        : [
                                                            sc.addedMatches > 0 ? `+${sc.addedMatches} m.` : '',
                                                            sc.modifiedMatches > 0 ? `${sc.modifiedMatches} MAJ` : '',
                                                        ].filter(Boolean).join(' · ') || 'Infos MAJ'}
                                                </span>
                                                <ArrowUpRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-amber-300" />
                                            </div>
                                        </button>
                                    ))}

                                    {diff.addedCompetitors.map(c => (
                                        <div
                                            key={`comp-add-${c.id}`}
                                            onClick={() => navigate(`/competitors/${c.id}`)}
                                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-violet-500/[0.06] hover:bg-violet-500/[0.12] border border-violet-400/20 text-sm cursor-pointer transition-colors"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-violet-500/25 text-violet-200 border border-violet-400/40">
                                                    Nouvel athlète
                                                </span>
                                                <span className="font-bold text-white">{c.name}</span>
                                            </div>
                                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                                        </div>
                                    ))}

                                    {diff.updatedCompetitors.map(c => (
                                        <div
                                            key={`comp-upd-${c.id}`}
                                            onClick={() => navigate(`/competitors/${c.id}`)}
                                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-sm cursor-pointer transition-colors"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase bg-slate-600/40 text-slate-200 border border-white/15">
                                                    Athlète modifié
                                                </span>
                                                <span className="font-bold text-white">{c.name}</span>
                                            </div>
                                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </section>

            {/* RESTORE + DANGER ZONE */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Import Section */}
                <div className="glass-panel p-6 rounded-2xl space-y-4">
                    <div className="flex items-center gap-3 mb-2">
                        <div className="p-3 bg-emerald-500/20 text-emerald-400 rounded-lg">
                            <Upload className="w-6 h-6" />
                        </div>
                        <div>
                            <h2 className="text-xl font-semibold">Restauration (Import)</h2>
                            <p className="text-sm text-slate-400">Restaurer un fichier initialData.json ou une sauvegarde</p>
                        </div>
                    </div>

                    <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-lg flex gap-3 text-amber-200 text-sm">
                        <AlertTriangle className="w-5 h-5 shrink-0" />
                        <p>Attention : Importer un fichier écrasera toutes les données actuelles de l&apos;application.</p>
                    </div>

                    <div className="relative">
                        <input
                            type="file"
                            accept=".json"
                            onChange={handleImport}
                            disabled={importing}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                        />
                        <button
                            type="button"
                            className="w-full py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl font-bold transition-all border border-white/10 flex items-center justify-center gap-2"
                        >
                            {importing ? (
                                <span className="animate-pulse">Importation...</span>
                            ) : (
                                <>
                                    <Upload className="w-5 h-5" />
                                    Choisir un fichier .json...
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* Danger Zone */}
                <div className="glass-panel p-6 rounded-2xl space-y-4 border border-red-500/20 flex flex-col justify-between">
                    <div className="space-y-4">
                        <div className="flex items-center gap-3 mb-2">
                            <div className="p-3 bg-red-500/20 text-red-500 rounded-lg">
                                <Database className="w-6 h-6" />
                            </div>
                            <div>
                                <h2 className="text-xl font-semibold text-red-400">Zone de Départ</h2>
                                <p className="text-sm text-slate-400">Actions destructrices</p>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 p-4 bg-slate-900/50 rounded-xl">
                            <div>
                                <div className="font-medium text-white">Réinitialiser l&apos;application</div>
                                <div className="text-sm text-slate-500">Supprime toutes les données définitivement</div>
                            </div>
                            <button
                                type="button"
                                onClick={handleReset}
                                className="px-4 py-2 bg-red-500/10 hover:bg-red-500 hover:text-white text-red-500 rounded-lg transition-colors font-medium text-sm shrink-0 cursor-pointer"
                            >
                                Tout effacer
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
