package br.gov.serpro.rtc.testesintegracao;

/**
 * Shared secret usado pelos testes de integracao para chamar as rotas de
 * calculo protegidas pelo TokenInternoFilter. O valor precisa ser igual ao de
 * CALCULADORA_INTERNAL_TOKEN em src/test/resources/application-testes.yml.
 */
public final class TokenInterno {

    public static final String HEADER = "X-Internal-Token";
    public static final String VALOR = "token-interno-de-testes";

    private TokenInterno() {
    }

}
