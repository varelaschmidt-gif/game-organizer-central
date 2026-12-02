import { formatBRL } from "@/lib/finance-view";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

async function invoke(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("mercado-pago", { body });
  if (error) {
    const response = error.context;
    const detail = response instanceof Response ? await response.json().catch(() => null) : null;
    throw new Error(detail?.error || "Mercado Pago indisponível. Tente novamente.");
  }
  return data;
}
export function MercadoPagoCheckout({ charge, guest, amount }: { charge?: string; guest?: string; amount: number }) {
  const availability = useQuery({
    queryKey: ["mp-available", charge, guest],
    retry: false,
    queryFn: () => invoke({ action: "available", charge, guest }),
  });
  const checkout = useMutation({
    mutationFn: () => invoke({ action: "checkout", charge, guest }),
    onSuccess: ({ url }) => {
      window.location.assign(url);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const fee = Math.floor((amount + 50) / 100);
  if (!availability.data?.available) return null;
  return (
    <div className="space-y-1 rounded-lg border p-3">
      <p>Valor da cobrança: {formatBRL(amount)} · Adicional de 1%: {formatBRL(fee)}</p>
      <Button disabled={checkout.isPending} onClick={() => checkout.mutate()}>
        Pagar {formatBRL(amount + fee)} pelo Mercado Pago
      </Button>
      <p className="text-sm">
        Escolha esta opção para confirmar o pagamento automaticamente. Use apenas uma forma de
        pagamento.
      </p>
    </div>
  );
}
type Review = { payment: string; description: string; status: string };
export function MercadoPagoSettings({ venue }: { venue: string }) {
  const [editing, setEditing] = useState(false);
  const [collector, setCollector] = useState("");
  const register = useMutation({
    mutationFn: () => invoke({ action: "register", venue, collector: collector.trim() }),
    onSuccess: () => {
      setEditing(false);
      setCollector("");
      toast.success("Conta recebedora verificada e registrada.");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const qc = useQueryClient();
  const key = ["mp-admin", venue];
  const settings = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("mp_admin_status", { _venue: venue });
      if (error) throw error;
      return data as { enabled: boolean; review: Review[] };
    },
  });
  const change = useMutation({
    mutationFn: (enabled: boolean) => invoke({ action: "configure", venue, enabled }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: key }),
        qc.invalidateQueries({ queryKey: ["mp-available"] }),
      ]);
      toast.success("Preferência atualizada");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  return (
    <details className="mb-4 rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">Baixa automática pelo Mercado Pago</summary>
      <p className="my-2 text-sm">
        A baixa manual continua disponível para dinheiro, Pix direto e outros recebimentos.
      </p>
      {settings.isError ? (
        <p>Configuração indisponível.</p>
      ) : (
        settings.data && (
          <>
            <Button
              type="button"
              variant="outline"
              aria-expanded={editing}
              onClick={() => setEditing(!editing)}
            >
              Registrar Conta
            </Button>
            {editing && (
              <div className="my-3 grid max-w-sm gap-2">
                <label>
                  ID da conta vendedora no Mercado Pago
                  <input
                    className="w-full rounded border p-2"
                    inputMode="numeric"
                    value={collector}
                    onChange={(event) => setCollector(event.target.value)}
                  />
                </label>
                <p className="text-sm">
                  Informe o User ID da conta autorizada para receber por esta quadra.
                </p>
                <Button
                  type="button"
                  disabled={register.isPending || !/^\d{1,20}$/.test(collector.trim())}
                  onClick={() => register.mutate()}
                >
                  Verificar e registrar
                </Button>
              </div>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={change.isPending}
              onClick={() => change.mutate(!settings.data.enabled)}
            >
              {settings.data.enabled ? "Desativar baixa automática" : "Ativar baixa automática"}
            </Button>
            {settings.data.review.length > 0 && (
              <div className="mt-3">
                <h4>Pagamentos para conferir no Mercado Pago</h4>
                <ul>
                  {settings.data.review.map((r) => (
                    <li key={r.payment}>
                      {r.description} · {r.payment} · {r.status}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )
      )}
    </details>
  );
}
