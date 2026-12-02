import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { publicAppUrl } from "@/lib/public-app-url";
import { formatBRL } from "@/lib/finance-view";

const db = supabase as any;
type Charge = {
  player_id: string;
  charge_id: string | null;
  token: string | null;
  amount: number;
  cancelled: boolean;
};

export function useGuestCharges(eventId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["guest-charges", eventId],
    enabled,
    refetchInterval: 15000,
    queryFn: async (): Promise<Charge[]> => {
      const { data, error } = await db.rpc("event_guest_charges", { _event_id: eventId });
      if (error) throw error;
      return data;
    },
  });
}

export function IncludeGuest({
  event,
  playerId,
  admin,
  onAdded,
}: {
  event: { id: string; venue_id: string };
  playerId?: string;
  admin: boolean;
  onAdded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [position, setPosition] = useState("Meia");
  const [responsible, setResponsible] = useState(playerId || "");
  const qc = useQueryClient();
  const players = useQuery({
    queryKey: ["guest-responsibles", event.venue_id],
    enabled: open && admin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("players")
        .select("id,name")
        .eq("venue_id", event.venue_id)
        .eq("status", "active")
        .eq("is_event_guest", false)
        .order("name");
      if (error) throw error;
      return data;
    },
  });
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await db.rpc("register_paid_event_guest", {
        _event_id: event.id,
        _name: name.trim(),
        _position: position,
        _responsible: admin ? responsible : playerId,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      setOpen(false);
      onAdded();
      setName("");
      toast.success("Avulso incluído com pagamento pendente");
      await Promise.all(
        ["event-rosters-calendar", "attendance", "guest-charges", "finance-data"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (!admin && !playerId) return null;
  return (
    <div className="mt-3">
      <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        Incluir avulso
      </Button>
      {open && (
        <form
          className="mt-2 grid max-w-sm gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add.mutate();
          }}
        >
          <label>
            Nome do avulso
            <Input
              required
              minLength={2}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Posição{" "}
            <select className="w-full rounded-md border bg-background p-2 text-foreground [color-scheme:dark]" value={position} onChange={(e) => setPosition(e.target.value)}>
              {["Goleiro", "Zagueiro", "Lateral", "Volante", "Meia", "Ponta", "Atacante"].map(
                (p) => (
                  <option key={p}>{p}</option>
                ),
              )}
            </select>
          </label>
          {admin && (
            <label>
              Responsável{" "}
              <select className="w-full rounded-md border bg-background p-2 text-foreground [color-scheme:dark]" required value={responsible} onChange={(e) => setResponsible(e.target.value)}>
                <option value="">Selecione</option>
                {players.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {players.isError && <p role="alert">Não foi possível carregar os responsáveis.</p>}
          <Button disabled={add.isPending}>Adicionar à lista</Button>
        </form>
      )}
    </div>
  );
}

export function GuestChargeActions({ charge }: { charge: Charge }) {
  const qc = useQueryClient();
  const pay = useMutation({
    mutationFn: async () => {
      const date = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      const { error } = await db.rpc("finance_record_payment", {
        _charge_id: charge.charge_id,
        _amount_cents: charge.amount,
        _method: "pix",
        _received_on: date,
        _notes: null,
        _idempotency_key: "guest-paid:" + charge.charge_id + ":" + charge.amount,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Pagamento registrado");
      await Promise.all(
        ["guest-charges", "finance-data", "finance-pix-payment", "attendance", "event-rosters-calendar"].map((key) =>
          qc.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const cancel = useMutation({
    mutationFn: async () => {
      const { error } = await db.rpc("cancel_pending_guest", { _charge: charge.charge_id });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success("Inscrição cancelada");
      await Promise.all(["guest-charges","finance-data","attendance","event-rosters-calendar"].map(key => qc.invalidateQueries({ queryKey: [key] })));
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (charge.cancelled) return <span>Cobrança cancelada</span>;
  if (charge.amount <= 0) return <div className="flex items-center gap-2"><span className="text-primary">Pago</span>{charge.charge_id && <Button size="sm" variant="outline" disabled={cancel.isPending} onClick={()=>{if(window.confirm("Cancelar a presença deste avulso? O pagamento continuará registrado no Financeiro.")) cancel.mutate();}}>Cancelar avulso</Button>}</div>;
  const url = charge.token ? publicAppUrl("/pix-avulso#" + charge.token) : "";
  const message =
    "Sua diária é de " +
    formatBRL(charge.amount) +
    ". Abra o link, copie o Pix e cole em Pix Copia e Cola no seu banco. Confira o valor e o recebedor antes de confirmar. " +
    url;
  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <span>Pagamento pendente · {formatBRL(charge.amount)}</span>
      {url && (
        <>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              navigator.clipboard.writeText(url).then(
                () => toast.success("Link copiado"),
                () => toast.error("Use Compartilhar no WhatsApp"),
              )
            }
          >
            Copiar link Pix
          </Button>
          <Button size="sm" variant="outline" asChild>
            <a
              href={"https://wa.me/?text=" + encodeURIComponent(message)}
              target="_blank"
              rel="noreferrer"
            >
              Compartilhar no WhatsApp
            </a>
          </Button>
        </>
      )}
      {charge.charge_id && <Button size="sm" variant="outline" disabled={pay.isPending || cancel.isPending} onClick={() => { if (window.confirm("Cancelar a inscrição e a cobrança deste avulso?")) cancel.mutate(); }}>Cancelar avulso</Button>}
      {charge.charge_id && (
        <Button
          size="sm"
          className="bg-green-700 text-white"
          disabled={pay.isPending || cancel.isPending}
          onClick={() => pay.mutate()}
        >
          Confirmar pagamento · Pago
        </Button>
      )}
    </div>
  );
}

export function PendingGuests({ rows, charges }: { rows: any[]; charges?: Charge[] }) {
  const pending = rows.filter(row => row.status === "payment_pending");
  if (!pending.length) return null;
  return <section className="my-3 space-y-2"><h4 className="font-semibold">Avulsos com pagamento pendente ({pending.length})</h4>
    {pending.map(row => {
      const charge = charges?.find(item => item.player_id === row.player_id);
      return <div className="space-y-1 rounded-md border p-2" key={row.id}><p>{row.players?.name ?? "Avulso"}</p>
        {charge ? <GuestChargeActions charge={charge} /> : <p>Consultando cobrança…</p>}</div>;
    })}
  </section>;
}
