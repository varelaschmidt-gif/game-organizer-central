import { MercadoPagoCheckout } from "@/components/mercado-pago";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { financeRpc, type FinanceInstructions } from "@/lib/finance-client";
import { formatBRL } from "@/lib/finance-view";
import { pixCopyAndPaste } from "@/lib/pix-payment";
import { Button } from "@/components/ui/button";

export function FinancePixPayment({ chargeId }: { chargeId: string }) {
  const payment = useQuery({
    queryKey: ["finance-pix-payment", chargeId],
    staleTime: 0,
    queryFn: async () => {
      const { data: charge, error } = await supabase
        .from("finance_charge_balances")
        .select("description,status,outstanding_cents,venue_id")
        .eq("id", chargeId)
        .maybeSingle();
      if (error) throw error;
      if (!charge) return null;
      const amount = Number(charge.outstanding_cents);
      if (charge.status !== "open" || amount <= 0 || !charge.venue_id) {
        return { charge, amount, instructions: null };
      }
      const result = await financeRpc("finance_get_instructions", { _venue_id: charge.venue_id });
      if (result.error) throw result.error;
      return { charge, amount, instructions: result.data as FinanceInstructions | null };
    },
  });
  const result = payment.data;
  let code = "";
  if (result?.instructions?.pix_key) {
    try {
      code = pixCopyAndPaste(
        result.instructions.pix_key,
        result.instructions.pix_key_type ?? "",
        result.instructions.pix_receiver_name ?? "",
        result.amount,
      );
    } catch {
      // Keep the page usable when the administrator's Pix configuration is invalid.
    }
  }

  return (
    <section className="mx-auto max-w-lg space-y-4 rounded-xl border bg-card p-5">
      <h1 className="font-display text-2xl font-bold">Pagamento por Pix</h1>
      {payment.isFetching ? (
        <p>Consultando cobrança…</p>
      ) : payment.isError ? (
        <p role="alert">Não foi possível consultar a cobrança. Tente novamente.</p>
      ) : !result ? (
        <p>Cobrança indisponível para esta conta.</p>
      ) : (
        <>
          <p className="font-semibold">{result.charge.description}</p>
          {result.charge.status !== "open" || result.amount <= 0 ? (
            <p>Esta cobrança não tem pagamento em aberto.</p>
          ) : (
            <>
              <p className="text-2xl font-bold">{formatBRL(result.amount)}</p>
              <MercadoPagoCheckout charge={chargeId} amount={result.amount} />
              {code ? (
                <>
                  {result.instructions?.pix_receiver_name && (
                    <p>Recebedor: {result.instructions.pix_receiver_name}</p>
                  )}
                  <textarea
                    aria-label="Código Pix Copia e Cola"
                    readOnly
                    value={code}
                    rows={3}
                    className="w-full rounded-md border bg-background p-2 text-sm"
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <Button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(code);
                        toast.success("Código Pix copiado.");
                      } catch {
                        toast.info("Selecione e copie o código acima.");
                      }
                    }}
                  >
                    Copiar código Pix
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    Abra o app do seu banco, selecione Pix Copia e Cola e confira o valor e o
                    recebedor antes de confirmar. O administrador confere o recebimento para dar
                    baixa.
                  </p>
                </>
              ) : (
                <p>Peça ao administrador para revisar a configuração Pix da quadra.</p>
              )}
            </>
          )}
        </>
      )}
      <Link to="/financeiro" search={{}} className="block text-sm font-semibold text-primary">
        Voltar ao Financeiro
      </Link>
    </section>
  );
}
