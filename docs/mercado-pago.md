# Baixa opcional pelo Mercado Pago

O administrador ativa a opção no Financeiro de cada quadra. O Pix direto e os recebimentos manuais continuam disponíveis. O link da cobrança e o link do avulso passam a oferecer também o checkout hospedado. O pagador escolhe uma forma de pagamento. O checkout soma 1% ao saldo em aberto, arredondado ao centavo mais próximo. A conciliação exige o total com adicional e liquida o principal. Tarifas do provedor podem reduzir o líquido recebido pela quadra.

## Preparação para homologação

1. Aplicar primeiro a migração dos avulsos e depois a migração optional_mercado_pago no Supabase de testes. Publicar a Edge Function mercado-pago nesse mesmo ambiente com a configuração verify_jwt=false. A função autentica cada ação internamente e verifica a assinatura de webhook.
2. Criar uma aplicação Checkout Pro no Mercado Pago Developers e usar comprador e vendedor de teste distintos. Para cada quadra, provisionar no servidor um token da conta vendedora autorizada para a mesma aplicação. O painel do app apenas ativa ou desativa a conta já vinculada.
3. Em **Supabase → Edge Functions → Secrets**, cadastrar MP_ENVIRONMENT como test, MP_WEBHOOK_SECRET como a assinatura de Webhooks da aplicação e MP_VENUE_ACCOUNTS como um objeto JSON indexado por UUID da quadra. Cada entrada contém token e collector (ID da conta vendedora, como texto). Manter credenciais fora do frontend, do GitHub e do chat.
4. Configurar notificações de pagamentos. A preferência informa a URL HTTPS da função com webhook=1, venue igual ao UUID da quadra e source_news=webhooks. O retorno do comprador ao app não confirma recebimento. A assinatura deve pertencer à aplicação que emitiu a notificação.
5. Ativar em Financeiro → Configurações financeiras desta quadra → Baixa automática pelo Mercado Pago. Testar aprovação, repetição do webhook e dinheiro recebido antes de uma aprovação tardia. Conferir um único lançamento e verificar a lista de pagamentos para conferir.
6. Antes da liberação comercial, verificar a conta recebedora e as condições comerciais de cada quadra. Produção requer credenciais e segredo do ambiente correto e MP_ENVIRONMENT=production.

## Conciliação

O backend consulta o pagamento pela API e confere identificador, referência da tentativa, conta recebedora, ambiente, moeda, valor e saldo da cobrança. O lançamento da baixa registra o principal. Cobranças canceladas ou já quitadas, divergências de valor, segundo pagamento, estornos e chargebacks ficam para conferência administrativa. A listagem informa o ID para localizar a operação no painel do Mercado Pago. Estornos e ajustes de caixa exigem conferência manual. Ao desativar a opção, conservar as credenciais enquanto houver pagamentos anteriores sujeitos a notificações.

[Preferências de checkout](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/additional-settings/payment-methods) · [Webhooks](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro/payment-notifications)
