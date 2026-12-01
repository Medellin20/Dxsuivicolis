'use client';

import Image from 'next/image';
import fedexLogo from './fedex-logo.png';

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ArrowRight, Check, Clock3, Copy, MapPin, Package, Plus, Search, Settings2, ShieldCheck, Truck, X, LockKeyhole, LogOut } from 'lucide-react';

type Shipment = {
  id: string; tracking_code: string; reference: string; customer_name: string; customer_phone: string | null;
  vehicle_label: string; origin: string; destination: string; current_status: string; eta: string | null;
  intermediate_cities?: string[];
  created_at: string; updated_at: string;
};
type Event = { id: string; shipment_id: string; title: string; location: string; description: string | null; occurred_at: string; is_completed: boolean; };

const parseIntermediateCities = (value: string) =>
  value.split(/\r?\n/).map((city) => city.trim()).filter(Boolean);

const demoShipment: Omit<Shipment, 'id' | 'created_at' | 'updated_at'> = {
  tracking_code: 'FEDEX-2409-8472', reference: 'FEDEX-8472', customer_name: 'Andrea García', customer_phone: null,
  vehicle_label: 'Paquete de demostración', origin: 'Ciudad de México, México', destination: 'Guadalajara, México', current_status: 'En tránsito', eta: 'Por confirmar',
};
const demoEvents: Omit<Event, 'id' | 'shipment_id'>[] = [
  { title: 'En tránsito', location: 'Querétaro, México', description: 'El paquete va camino a su destino.', occurred_at: new Date().toISOString(), is_completed: false },
  { title: 'Paquete recolectado', location: 'Centro logístico — Ciudad de México', description: 'El centro logístico recibió el paquete.', occurred_at: new Date(Date.now() - 86400000).toISOString(), is_completed: true },
  { title: 'Envío registrado', location: 'Centro logístico', description: 'Se registró la solicitud de envío.', occurred_at: new Date(Date.now() - 172800000).toISOString(), is_completed: true },
];

// Compatibilidad con estados registrados antes de la localización.
const statusLabels = new Map([
  ['En préparation', 'En preparación'],
  ['Véhicule pris en charge', 'Paquete recolectado'],
  ['En route', 'En tránsito'],
  ['Arrivé à destination', 'Llegó a destino'],
  ['Livré', 'Entregado'],
]);
const statusOptions = Array.from(statusLabels.values());
const formatStatus = (value: string) => statusLabels.get(value) ?? value;

// Mostrar la marca actual sin cambiar los números de rastreo ya emitidos.
const formatReference = (value: string) => value.replace(/^LC-/i, 'FEDEX-');

const legacyText = new Map([
  ['Dossier créé', 'Envío registrado'],
  ['Dossier confirmé', 'Envío registrado'],
  ['Livraison en cours', 'En tránsito'],
  ['Véhicule pris en charge', 'Paquete recolectado'],
  ['Le dossier de transport a été créé.', 'Se registró el envío.'],
  ['Votre demande de transport a bien été enregistrée.', 'Se registró la solicitud de envío.'],
  ['Votre véhicule est en route vers sa destination finale.', 'El paquete va camino a su destino.'],
  ['Le véhicule a été chargé et sécurisé par notre équipe.', 'El centro logístico recibió el paquete.'],
  ['Service logistique', 'Centro logístico'],
  ['À confirmer', 'Por confirmar'],
]);

function formatShipmentText(value: string) {
  return (legacyText.get(value.trim()) ?? value)
    .replace(/\bCentre\s+(?:LC\s+Laurent(?:\s+Crash\s+Autos)?|FedEx)\b/gi, 'Centro FedEx')
    .replace(/\bLC\s+Laurent(?:\s+Crash\s+Autos)?\b|\bLaurent\s+Crash\s+Autos\b/gi, 'FedEx');
}
const formatDate = (value: string) => new Intl.DateTimeFormat('es-419', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(value));

export default function TrackingPortal({ adminOnly = false }: { adminOnly?: boolean }) {
  const [view, setView] = useState<'track' | 'admin'>('track');
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [trackingCode, setTrackingCode] = useState('');
  const [selected, setSelected] = useState<Shipment | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [editingRoute, setEditingRoute] = useState<Shipment | null>(null);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [authChecked, setAuthChecked] = useState(!adminOnly);
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [newForm, setNewForm] = useState({ reference: '', customer_name: '', vehicle_label: '', origin: '', destination: '', eta: '', intermediateCities: '' });

  const loadData = async () => {
    setLoading(true);
    const [{ data: shipmentRows }, { data: eventRows }] = await Promise.all([
      supabase.from('shipments').select('*').order('created_at', { ascending: false }),
      supabase.from('shipment_events').select('*').order('occurred_at', { ascending: false }),
    ]);
    let rows = (shipmentRows ?? []) as Shipment[];
    if (!rows.length) {
      const { data: created } = await supabase.from('shipments').insert(demoShipment).select().maybeSingle();
      if (created) {
        rows = [created as Shipment];
        const seeded = demoEvents.map((event) => ({ ...event, shipment_id: created.id }));
        const { data: createdEvents } = await supabase.from('shipment_events').insert(seeded).select();
        setEvents((createdEvents ?? []) as Event[]);
      }
    } else setEvents((eventRows ?? []) as Event[]);
    setShipments(rows);
    setLoading(false);
  };

  useEffect(() => {
    if (!adminOnly) return;
    fetch('/api/admin/session').then((response) => response.json()).then((result) => {
      setAdminAuthenticated(Boolean(result.authenticated));
    }).catch(() => setAuthError('No se pudo verificar la sesión.')).finally(() => setAuthChecked(true));
  }, [adminOnly]);

  useEffect(() => { if (!adminOnly || adminAuthenticated) void loadData(); }, [adminOnly, adminAuthenticated]);

  useEffect(() => {
    if (adminOnly || !selected) return;
    const shipmentId = selected.id;
    const refreshShipment = async () => {
      const { data } = await supabase.from('shipments').select('current_status, origin, destination, intermediate_cities, updated_at').eq('id', shipmentId).maybeSingle();
      if (data) setSelected((current) => current?.id === shipmentId ? { ...current, ...data } : current);
    };
    void refreshShipment();
    const interval = window.setInterval(() => { void refreshShipment(); }, 8000);
    return () => window.clearInterval(interval);
  }, [adminOnly, selected?.id]);

  const logIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError('');
    const response = await fetch('/api/admin/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: adminPassword }),
    });
    const result = await response.json();
    if (!response.ok) { setAuthError(result.error ?? 'No se pudo iniciar sesión.'); return; }
    setAdminAuthenticated(true);
    setAdminPassword('');
  };
  const logOut = async () => {
    await fetch('/api/admin/session', { method: 'DELETE' });
    setAdminAuthenticated(false);
    setAuthChecked(true);
  };

  const selectedEvents = useMemo(() => selected ? events.filter((event) => event.shipment_id === selected.id).sort((a, b) => +new Date(b.occurred_at) - +new Date(a.occurred_at)) : [], [events, selected]);
  const stats = useMemo(() => ({ total: shipments.length, active: shipments.filter((s) => !['Entregado', 'Llegó a destino'].includes(formatStatus(s.current_status))).length, delivered: shipments.filter((s) => formatStatus(s.current_status) === 'Entregado').length }), [shipments]);

  const findShipment = () => {
    const code = trackingCode.trim().toUpperCase();
    const result = shipments.find((shipment) => shipment.tracking_code.toUpperCase() === code)
      ?? shipments.find((shipment) => formatReference(shipment.tracking_code).toUpperCase() === formatReference(code));
    setSelected(result ?? null);
    setMessage(result ? '' : 'No encontramos un envío con ese número. Verifica los caracteres e inténtalo de nuevo.');
    if (result) document.getElementById('tracking-result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const copyCode = async (code: string) => { await navigator.clipboard?.writeText(code); setMessage('Número de rastreo copiado.'); setTimeout(() => setMessage(''), 2200); };

  const updateStatus = async (shipment: Shipment, status: string) => {
    const { error } = await supabase.from('shipments').update({ current_status: status, updated_at: new Date().toISOString() }).eq('id', shipment.id);
    if (!error) { await loadData(); setSelected({ ...shipment, current_status: status }); }
  };
  const addShipment = async () => {
    if (!newForm.reference || !newForm.customer_name || !newForm.vehicle_label || !newForm.origin || !newForm.destination) return;
    const code = `FEDEX-${new Date().getFullYear().toString().slice(2)}${Math.floor(10 + Math.random() * 89)}-${Math.floor(1000 + Math.random() * 8999)}`;
    const { intermediateCities, ...shipment } = newForm;
    const stops = parseIntermediateCities(intermediateCities);
    const { data } = await supabase.from('shipments').insert({
      ...shipment, tracking_code: code, current_status: 'En preparación',
      ...(stops.length ? { intermediate_cities: stops } : {}),
    }).select().maybeSingle();
    if (data) { await supabase.from('shipment_events').insert({ shipment_id: data.id, title: 'Envío registrado', location: 'Centro FedEx', description: 'Se registró el envío.', is_completed: true }); setShowNew(false); setNewForm({ reference: '', customer_name: '', vehicle_label: '', origin: '', destination: '', eta: '', intermediateCities: '' }); await loadData(); }
  };

  return <main className="min-h-screen bg-[#F8F6FA]">
    <header className="sticky top-0 z-30 border-b border-black/10 bg-brand/95 text-white backdrop-blur-md">
      <div className="mx-auto flex h-[76px] max-w-[1320px] items-center justify-between px-5 lg:px-10">
        <a href="/" className="flex items-center gap-3 text-left">
          <Image src={fedexLogo} alt="FedEx Express" priority className="h-12 w-auto rounded object-contain" />
          <span className="hidden border-l border-white/20 pl-3 text-[10px] font-bold uppercase tracking-[.22em] text-white/75 sm:block">Rastreo<br />de envíos</span>
        </a>
        {!adminOnly && <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[.06] p-1 text-xs font-semibold">
          <button onClick={() => setView('track')} className={`rounded-full px-4 py-2 transition ${view === 'track' ? 'bg-brand-orange text-brand-dark' : 'text-white/80 hover:text-white'}`}>Rastrear un envío</button>
        </div>}
      </div>
    </header>

    {!adminOnly && view === 'track' ? <>
      <section className="tracking-hero relative isolate overflow-hidden bg-brand text-white">
        <div aria-hidden="true" className="tracking-hero-photo absolute inset-x-0 top-0 -z-10 lg:inset-y-0 lg:left-[36%]" />
        <div className="tracking-hero-content relative mx-auto max-w-[1320px] px-5 pb-12 sm:px-8 lg:px-10 lg:py-16">
          <div className="grid max-w-lg gap-8">
            <div className="animate-rise"><div className="mb-6 flex items-center gap-3 text-xs font-bold uppercase tracking-[.2em] text-brand-orange-hover">Envíos en Latinoamérica</div>
              <h1 className="font-display max-w-xl text-4xl font-bold leading-[.98] tracking-[-.05em] sm:text-6xl">Tu paquete,<br /><span className="text-brand-orange">en cada paso.</span></h1>
              <p className="mt-7 max-w-lg text-base leading-7 text-white/80">Consulta el estado de tu envío y revisa su recorrido con tu número de rastreo.</p>
            </div>
            <div className="relative rounded-[28px] border border-white/15 bg-brand-dark/90 p-5 shadow-2xl backdrop-blur-md sm:p-8">
              <div className="mb-8 flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-white/75">Rastreo de paquetes</p><h2 className="font-display mt-2 text-2xl font-bold">¿Dónde está tu paquete?</h2></div><div className="rounded-2xl bg-brand-orange p-3 text-brand-dark"><Truck size={22} /></div></div>
              <label className="mb-2 block text-xs font-semibold text-white/75" htmlFor="tracking">Número de rastreo</label>
              <div className="flex gap-2 rounded-xl border border-white/15 bg-black/20 p-1.5 focus-within:border-brand-orange"><input id="tracking" value={trackingCode} onChange={(e) => setTrackingCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && findShipment()} placeholder="Ej. FEDEX-2409-8472" className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm font-semibold uppercase tracking-wider text-white outline-none" /><button aria-label="Buscar envío" onClick={findShipment} className="flex items-center gap-2 rounded-lg bg-brand-orange px-4 py-3 text-sm font-bold text-brand-dark transition hover:bg-brand-orange-hover"><Search size={16} /> <span className="hidden sm:inline">Buscar</span></button></div>
              <div className="mt-5 flex items-center gap-2 text-xs text-white/75"><ShieldCheck size={15} className="text-brand-orange" /> Ten a la mano el número que recibiste para tu envío.</div>
              {message && <p className="mt-4 text-sm text-[#ff757a]">{message}</p>}
            </div>
          </div>
        </div>
      </section>
      <section id="tracking-result" className="mx-auto max-w-[1320px] px-5 py-12 lg:px-10 lg:py-16">
        {!selected ? <div className="grid gap-5 md:grid-cols-3"><Feature icon={<MapPin />} title="Ubicación del paquete" text="Consulta los lugares registrados en cada etapa." /><Feature icon={<Clock3 />} title="Estado del envío" text="Revisa la última actualización de tu envío." /><Feature icon={<ShieldCheck />} title="Entrega estimada" text="Consulta la fecha estimada cuando esté disponible." /></div> : <TrackingCard shipment={selected} events={selectedEvents} onCopy={copyCode} />}
      </section>
      <SiteFooter />
    </> : adminOnly ? (authChecked && adminAuthenticated
      ? <AdminView shipments={shipments} events={events} stats={stats} loading={loading} onEditRoute={setEditingRoute} onStatus={updateStatus} onNew={() => setShowNew(true)} onCopy={copyCode} onLogOut={logOut} />
      : <AdminLogin checked={authChecked} password={adminPassword} setPassword={setAdminPassword} error={authError} onSubmit={logIn} />)
      : null}

    {adminAuthenticated && editingRoute && (
      <EditShipmentRoute
        key={editingRoute.id}
        shipment={editingRoute}
        onClose={() => setEditingRoute(null)}
        onSaved={(route) => {
          setShipments((current) => current.map((shipment) =>
            shipment.id === editingRoute.id ? { ...shipment, ...route } : shipment));
          setEditingRoute(null);
        }}
      />
    )}
    {showNew && <NewShipmentModal form={newForm} setForm={setNewForm} onClose={() => setShowNew(false)} onSubmit={addShipment} />}
  </main>;
}


function SiteFooter() {
  return (
    <footer className="border-t border-brand-platinum bg-white">
      <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-6 px-5 py-8 lg:px-10">
        <a href="/" aria-label="FedEx, inicio" className="inline-flex w-32 items-center">
          <Image src={fedexLogo} alt="FedEx Express" className="h-auto w-full rounded" />
        </a>
        <p className="text-sm text-[#62596B]">Rastreo de envíos en Latinoamérica</p>
        <a href="/#tracking" className="text-sm font-semibold text-brand hover:underline">Rastrear un envío</a>
      </div>
      <div className="border-t border-brand-platinum">
        <p className="mx-auto max-w-[1320px] px-5 py-4 text-xs text-[#62596B] lg:px-10">© {new Date().getFullYear()} FedEx. Todos los derechos reservados.</p>
      </div>
    </footer>
  );
}

function Feature({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm"><div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-light text-brand">{icon}</div><h3 className="font-display text-lg font-bold">{title}</h3><p className="mt-2 text-sm leading-6 text-black/55">{text}</p></div>; }
const routePosition = (index: number, count: number) => 4 + (index / (count - 1)) * 92;

function TrackingCard({ shipment, events, onCopy }: { shipment: Shipment; events: Event[]; onCopy: (code: string) => void }) {
  const statusIndex = Math.max(0, statusOptions.indexOf(formatStatus(shipment.current_status)));
  const progress = routePosition(statusIndex, statusOptions.length);
  const cities = [shipment.origin, ...(shipment.intermediate_cities ?? []), shipment.destination];
  const hasIntermediateCities = cities.length > 2;
  const markerCount = hasIntermediateCities ? cities.length : statusOptions.length;

  return <div className="animate-rise overflow-hidden rounded-[28px] border border-black/10 bg-white shadow-xl shadow-black/5">
    <div className="border-b border-black/10 bg-brand p-6 text-white sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-brand-orange-hover"><span className="live-pulse h-2 w-2 rounded-full bg-brand-orange" /> Estado del envío</div>
          <h2 className="font-display mt-3 text-3xl font-bold">{formatShipmentText(shipment.vehicle_label)}</h2>
          <p className="mt-2 text-sm text-white/75">Referencia {formatReference(shipment.reference)} · {shipment.customer_name}</p>
        </div>
        <div className="rounded-xl bg-white/10 px-4 py-3 text-right">
          <p className="text-[10px] uppercase tracking-widest text-white/75">Número de rastreo</p>
          <button onClick={() => onCopy(formatReference(shipment.tracking_code))} className="mt-1 flex items-center gap-2 font-mono text-sm font-bold text-white hover:text-brand-orange-hover">{formatReference(shipment.tracking_code)}<Copy size={14} /></button>
        </div>
      </div>
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <Info label="Origen" value={formatShipmentText(shipment.origin)} />
        <Info label="Destino" value={formatShipmentText(shipment.destination)} />
        <Info label="Entrega estimada" value={formatShipmentText(shipment.eta ?? 'Por confirmar')} />
      </div>
      <div className="mt-8 rounded-2xl border border-white/10 bg-white/[.05] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-[.15em] text-white/75">Progreso del envío</p>
          <span className="rounded-full bg-brand-orange/15 px-3 py-1 text-xs font-bold text-brand-orange-hover">{formatStatus(shipment.current_status)}</span>
        </div>
        <div className="overflow-x-auto rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange"
          role={hasIntermediateCities ? 'region' : undefined}
          aria-label={hasIntermediateCities ? 'Ciudades de la ruta' : undefined}
          tabIndex={hasIntermediateCities ? 0 : undefined}>
          <div className="px-3 pb-1 pt-8" style={{ minWidth: hasIntermediateCities ? cities.length * 92 : undefined }}>
            <div className="relative h-2 rounded-full bg-white/15" role="progressbar" aria-label="Progreso del envío" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(statusIndex / (statusOptions.length - 1) * 100)}>
              <div className="absolute inset-y-0 left-0 rounded-full bg-brand-orange transition-[width] duration-1000 ease-out motion-reduce:transition-none" style={{ width: `${progress}%` }} />
              {Array.from({ length: markerCount }, (_, index) => {
                const position = routePosition(index, markerCount);
                return <span key={index} aria-hidden="true" className={`absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition-colors duration-500 ${position <= progress ? 'border-brand-orange-hover bg-brand-orange' : 'border-brand-platinum bg-brand-dark'}`} style={{ left: `${position}%` }} />;
              })}
              <span className="shipment-marker absolute top-1/2 z-10 -translate-x-1/2 -translate-y-[85%] text-brand-orange" style={{ left: `${progress}%` }} aria-hidden="true">
                <span className="delivery-van">
                  <span className="delivery-van-body"><span>Fed<span>Ex</span></span></span>
                  <span className="delivery-van-cab" />
                  <span className="delivery-van-wheel delivery-van-wheel-rear" />
                  <span className="delivery-van-wheel delivery-van-wheel-front" />
                </span>
              </span>
            </div>
            <ol className="mt-3 grid grid-cols-1 grid-rows-1 text-[11px] font-medium text-white/85" aria-label="Ruta del envío">
              {cities.map((city, index) => {
                const isOrigin = index === 0;
                const isDestination = index === cities.length - 1;
                const position = routePosition(index, cities.length);
                return (
                  <li key={index} className="col-start-1 row-start-1 min-w-0 break-words"
                    style={{
                      width: `${100 / cities.length}%`,
                      marginLeft: `${isOrigin ? 0 : isDestination ? 100 - 100 / cities.length : position}%`,
                      transform: isOrigin || isDestination ? undefined : 'translateX(-50%)',
                      textAlign: isOrigin ? 'left' : isDestination ? 'right' : 'center',
                    }}>
                    {formatShipmentText(city)}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </div>
    <div className="p-6 sm:p-8">
      <div className="mb-6 flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.17em] text-black/40">Historial del envío</p><h3 className="font-display mt-1 text-xl font-bold">Últimos movimientos</h3></div><span className="rounded-full bg-brand-light px-3 py-1.5 text-xs font-bold text-brand-dark">{formatStatus(shipment.current_status)}</span></div>
      <div className="space-y-0">{events.length ? events.map((event, index) => <div className="relative flex gap-4 pb-7" key={event.id}><div className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-4 border-white bg-brand text-white shadow-sm">{event.is_completed ? <Check size={14} strokeWidth={3} /> : <Truck size={14} />}</div>{index < events.length - 1 && <div className="absolute left-[15px] top-8 h-full w-0.5 bg-brand/20" />}<div className="min-w-0 pt-0.5"><div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h4 className="font-bold">{formatShipmentText(event.title)}</h4><span className="text-xs text-black/40">{formatDate(event.occurred_at)}</span></div><p className="mt-1 flex items-center gap-1 text-sm font-medium text-brand"><MapPin size={13} /> {formatShipmentText(event.location)}</p>{event.description && <p className="mt-1 text-sm leading-6 text-black/55">{formatShipmentText(event.description)}</p>}</div></div>) : <p className="text-sm text-black/50">Aún no hay movimientos registrados para este envío.</p>}</div>
    </div>
  </div>;
}
function Info({ label, value }: { label: string; value: string }) { return <div className="border-l-2 border-brand-orange pl-3"><p className="text-[10px] font-bold uppercase tracking-widest text-white/75">{label}</p><p className="mt-1 text-sm font-semibold">{value}</p></div>; }

function AdminLogin({ checked, password, setPassword, error, onSubmit }: { checked: boolean; password: string; setPassword: (value: string) => void; error: string; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void }) { return <section className="mx-auto flex min-h-[calc(100vh-76px)] max-w-[1320px] items-center justify-center px-5 py-12"><form onSubmit={onSubmit} className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-7 shadow-xl sm:p-9"><div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-light text-brand"><LockKeyhole size={22} /></div><p className="text-xs font-bold uppercase tracking-[.18em] text-brand">Acceso seguro</p><h1 className="font-display mt-2 text-3xl font-bold">Acceso de administración</h1><p className="mt-2 text-sm leading-6 text-black/55">Ingresa la contraseña de administración para gestionar los envíos.</p><label htmlFor="admin-password" className="mb-2 mt-6 block text-xs font-bold text-black/60">Contraseña</label><input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-lg border border-black/15 bg-[#F8F6FA] px-3 py-3 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10" />{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<button disabled={!checked} className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-60">{checked ? 'Iniciar sesión' : 'Verificando…'}</button></form></section>; }

function AdminView({ shipments, events, stats, loading, onEditRoute, onStatus, onNew, onCopy, onLogOut }: { shipments: Shipment[]; events: Event[]; stats: { total: number; active: number; delivered: number }; loading: boolean; onEditRoute: (shipment: Shipment) => void; onStatus: (shipment: Shipment, status: string) => void; onNew: () => void; onCopy: (code: string) => void; onLogOut: () => void }) { return <section className="mx-auto max-w-[1320px] px-5 py-10 lg:px-10 lg:py-14"><div className="flex flex-wrap items-end justify-between gap-5"><div><div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-brand"><Settings2 size={14} /> Panel de administración</div><h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Envíos</h1><p className="mt-3 text-black/55">Registra envíos y actualiza su estado.</p></div><div className="flex gap-3"><button onClick={onLogOut} className="flex items-center gap-2 rounded-xl border border-black/15 px-4 py-3 text-sm font-bold text-black/60 hover:bg-black/[.04]"><LogOut size={16} /> Cerrar sesión</button><button onClick={onNew} className="flex items-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-white shadow-lg shadow-brand/20 transition hover:bg-brand-dark"><Plus size={18} /> Nuevo envío</button></div></div><div className="mt-10 grid gap-4 sm:grid-cols-3"><Stat label="Envíos registrados" value={stats.total} icon={<Package />} /><Stat label="Envíos activos" value={stats.active} icon={<Truck />} accent /><Stat label="Entregas completadas" value={stats.delivered} icon={<Check />} /></div><div className="mt-10 overflow-hidden rounded-2xl border border-black/10 bg-white shadow-sm"><div className="flex items-center justify-between border-b border-black/10 p-5"><div><h2 className="font-display text-xl font-bold">Todos los envíos</h2><p className="mt-1 text-xs text-black/45">Cambia el estado para actualizar el rastreo.</p></div><span className="rounded-full bg-black/[.04] px-3 py-1 text-xs font-bold text-black/50">{shipments.length} envío{shipments.length === 1 ? '' : 's'}</span></div>{loading ? <div className="p-8 text-sm text-black/45">Cargando envíos…</div> : <div className="divide-y divide-black/[.08]">{shipments.map((shipment) => <div key={shipment.id} className="flex flex-wrap items-center gap-4 p-5 transition hover:bg-black/[.02]"><div className="flex min-w-[220px] flex-1 items-center gap-4"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand text-white"><Truck size={19} /></div><div><p className="font-bold">{formatShipmentText(shipment.vehicle_label)}</p><p className="mt-1 text-xs text-black/45">{shipment.customer_name} · {formatReference(shipment.reference)}</p></div></div><div className="flex items-center gap-2 text-xs text-black/55"><MapPin size={14} className="text-brand" /> {formatShipmentText(shipment.origin)} <ArrowRight size={13} /> {formatShipmentText(shipment.destination)}</div><div className="flex flex-wrap items-center gap-2"><button type="button" onClick={() => onEditRoute(shipment)} className="rounded-lg border border-brand/25 px-3 py-2 text-xs font-bold text-brand hover:bg-brand-light">Editar ruta</button><button onClick={() => onCopy(formatReference(shipment.tracking_code))} className="rounded-lg border border-black/10 px-3 py-2 font-mono text-xs font-bold text-black/60 hover:border-brand hover:text-brand">{formatReference(shipment.tracking_code)}</button><select aria-label={`Estado de ${formatShipmentText(shipment.vehicle_label)}`} value={formatStatus(shipment.current_status)} onChange={(e) => onStatus(shipment, e.target.value)} className="rounded-lg border border-black/10 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand">{statusOptions.map((status) => <option key={status} value={status}>{status}</option>)}</select></div></div>)}</div>}</div><p className="mt-5 flex items-center gap-2 text-xs text-black/40"><ShieldCheck size={14} /> Los cambios se muestran en la página de rastreo.</p></section>; }
function Stat({ label, value, icon, accent }: { label: string; value: number; icon: React.ReactNode; accent?: boolean }) { return <div className={`rounded-2xl border p-5 ${accent ? 'border-brand/25 bg-brand-light' : 'border-black/10 bg-white'}`}><div className="flex items-start justify-between"><span className={`flex h-9 w-9 items-center justify-center rounded-lg ${accent ? 'bg-brand text-white' : 'bg-black/[.05] text-black/60'}`}>{icon}</span><span className="font-display text-3xl font-bold">{value}</span></div><p className="mt-5 text-xs font-bold uppercase tracking-wider text-black/45">{label}</p></div>; }
function NewShipmentModal({ form, setForm, onClose, onSubmit }: { form: { reference: string; customer_name: string; vehicle_label: string; origin: string; destination: string; eta: string; intermediateCities: string }; setForm: React.Dispatch<React.SetStateAction<{ reference: string; customer_name: string; vehicle_label: string; origin: string; destination: string; eta: string; intermediateCities: string }>>; onClose: () => void; onSubmit: () => void }) { const fields: { key: keyof typeof form; label: string; placeholder: string }[] = [{ key: 'reference', label: 'Referencia del envío', placeholder: 'FEDEX-2024-001' }, { key: 'customer_name', label: 'Nombre del cliente', placeholder: 'Nombre y apellido' }, { key: 'vehicle_label', label: 'Descripción del paquete', placeholder: 'Ej. Caja de documentos' }, { key: 'origin', label: 'Origen (ciudad y país)', placeholder: 'Ej. Ciudad de México, México' }, { key: 'destination', label: 'Destino (ciudad y país)', placeholder: 'Ej. Bogotá, Colombia' }, { key: 'eta', label: 'Entrega estimada', placeholder: 'Ej. Mañana, 14:00' }]; return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-5 backdrop-blur-sm"><div className="max-h-[calc(100dvh-2.5rem)] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-brand">Registro de envíos</p><h2 className="font-display mt-2 text-2xl font-bold">Registrar un envío</h2></div><button aria-label="Cerrar" onClick={onClose} className="rounded-lg p-2 text-black/50 hover:bg-black/5"><X size={20} /></button></div><div className="mt-7 grid gap-4 sm:grid-cols-2">{fields.map((field) => <label key={field.key} className={field.key === 'vehicle_label' ? 'sm:col-span-2' : ''}><span className="mb-1.5 block text-xs font-bold text-black/55">{field.label}</span><input value={form[field.key]} onChange={(e) => setForm((current) => ({ ...current, [field.key]: e.target.value }))} placeholder={field.placeholder} className="w-full rounded-lg border border-black/15 bg-[#F8F6FA] px-3 py-2.5 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/10" /></label>)}<div className="sm:col-span-2"><IntermediateCitiesField value={form.intermediateCities} onChange={(intermediateCities) => setForm((current) => ({ ...current, intermediateCities }))} /></div></div><div className="mt-7 flex justify-end gap-3"><button onClick={onClose} className="rounded-lg px-4 py-2.5 text-sm font-semibold text-black/60 hover:bg-black/5">Cancelar</button><button onClick={onSubmit} className="rounded-lg bg-brand px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-dark">Registrar envío</button></div></div></div>; }

type ShipmentRoute = Pick<Shipment, 'origin' | 'destination' | 'intermediate_cities' | 'updated_at'>;

function EditShipmentRoute({ shipment, onClose, onSaved }: {
  shipment: Shipment;
  onClose: () => void;
  onSaved: (route: ShipmentRoute) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const origin = String(fields.get('origin') ?? '').trim();
    const destination = String(fields.get('destination') ?? '').trim();
    const intermediateCities = parseIntermediateCities(String(fields.get('intermediateCities') ?? ''));
    if (!origin || !destination) {
      setError('Completa el origen y el destino.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const { data, error: updateError } = await supabase.from('shipments')
        .update({ origin, destination, intermediate_cities: intermediateCities, updated_at: new Date().toISOString() })
        .eq('id', shipment.id)
        .eq('updated_at', shipment.updated_at)
        .select('origin, destination, intermediate_cities, updated_at')
        .maybeSingle();

      if (updateError) throw updateError;
      if (!data) {
        setError('La ruta cambió o el envío ya no está disponible. Recarga la página e inténtalo de nuevo.');
        return;
      }
      onSaved(data);
    } catch {
      setError('No se pudo guardar la ruta. Inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl bg-white">
        <DialogHeader>
          <DialogTitle>Editar ruta</DialogTitle>
          <DialogDescription className="text-black/60">
            {formatReference(shipment.reference)} · {formatShipmentText(shipment.vehicle_label)}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="grid gap-4">
          <label className="grid gap-1.5 text-sm font-semibold">
            Origen (ciudad y país)
            <input name="origin" required defaultValue={formatShipmentText(shipment.origin)} readOnly={saving}
              className="rounded-lg border border-black/15 px-3 py-2 font-normal focus:outline-brand" />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold">
            Destino (ciudad y país)
            <input name="destination" required defaultValue={formatShipmentText(shipment.destination)} readOnly={saving}
              className="rounded-lg border border-black/15 px-3 py-2 font-normal focus:outline-brand" />
          </label>
          <IntermediateCitiesField initialValue={shipment.intermediate_cities?.join('\n')} disabled={saving} />
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <DialogFooter className="gap-2">
            <button type="button" onClick={onClose} disabled={saving} className="rounded-lg px-4 py-2 text-sm font-semibold hover:bg-black/5">Cancelar</button>
            <button type="submit" disabled={saving} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function IntermediateCitiesField({ initialValue, value, onChange, disabled }: {
  initialValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold">
      Ciudades intermedias (opcional)
      <span className="text-xs font-normal text-black/60">Una ciudad por línea, en orden de paso.</span>
      <textarea
        name="intermediateCities"
        rows={3}
        defaultValue={initialValue}
        value={value}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        readOnly={disabled}
        placeholder="Ej. Querétaro, México"
        className="rounded-lg border border-black/15 px-3 py-2 font-normal focus:outline-brand"
      />
    </label>
  );
}
