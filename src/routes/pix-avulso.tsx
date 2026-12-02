import { MercadoPagoCheckout } from "@/components/mercado-pago";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isPixChargeId, pixCopyAndPaste } from "@/lib/pix-payment";
import { formatBRL } from "@/lib/finance-view";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export const Route = createFileRoute("/pix-avulso")({ component: GuestPix });
function GuestPix() {
  const [token, setToken] = useState("");
  useEffect(() => {
    const read = () => setToken(window.location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const query = useQuery({
    queryKey: ["public-guest-pix", token],
    enabled: isPixChargeId(token),
    refetchInterval: 15000,
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .rpc("guest_pix_details", { _token: token })
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      return {
        ...data,
        code: pixCopyAndPaste(
          data.pix_key,
          data.key_type,
          data.receiver || "",
          Number(data.amount),
        ),
      };
    },
  });
  const data = query.data;
  return (
    <main className="mx-auto my-8 max-w-md space-y-4 rounded-xl border p-5">
      <h1 className="text-2xl font-bold">Pix da diária</h1>
      {query.isLoading ? (
        <p>Consultando diária…</p>
      ) : query.isError ? (
        <p role="alert">Não foi possível carregar o Pix. Consulte o responsável antes de pagar.</p>
      ) : !data ? (
        <p>Este link não tem uma diária disponível para pagamento.</p>
      ) : (
        <>
          <p className="text-xl font-bold">{formatBRL(data.amount)}</p>
          <MercadoPagoCheckout guest={token} amount={Number(data.amount)} />
          {data.receiver && <p>Recebedor: {data.receiver}</p>}
          <p>
            Copie o código abaixo. No seu banco, abra Pix Copia e Cola, cole o código e confira o
            recebedor e o valor antes de confirmar.
          </p>
          {data.instructions && <p className="whitespace-pre-line">{data.instructions}</p>}
          <textarea
            aria-label="Pix Copia e Cola"
            className="w-full rounded border p-2"
            rows={4}
            readOnly
            value={data.code}
            onFocus={(e) => e.target.select()}
          />
          <Button
            onClick={() =>
              navigator.clipboard.writeText(data.code).then(
                () => toast.success("Pix copiado"),
                () => toast.error("Selecione e copie o código acima"),
              )
            }
          >
            Copiar código Pix
          </Button>
          <p className="text-sm">
            O administrador confirma o pagamento após conferir o recebimento.
          </p>
        </>
      )}
    </main>
  );
}
