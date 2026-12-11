/*
 * Autenticacao interna entre o backend principal e esta calculadora.
 * Necessaria porque o servico fica publicamente exposto (o free tier do Render
 * nao oferece Private Service): toda requisicao de calculo deve apresentar o
 * shared secret via header X-Internal-Token.
 */
package br.gov.serpro.rtc.config.security;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Exige o shared secret (header X-Internal-Token) nas rotas de calculo do
 * Simples Nacional (classica e nao assistida). O actuator roda em porta propria
 * (health/metrics) e nao passa por este filtro, permanecendo acessivel ao
 * health check do Render.
 *
 * <p>O token e lido da variavel de ambiente {@code CALCULADORA_INTERNAL_TOKEN}.
 * Se ela nao estiver configurada, a rota responde 401 (falha fechada).
 */
@Component
public class TokenInternoFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-Internal-Token";

    private static final String PREFIXO_PROTEGIDO = "/calculadora/observabilidade/simples-nacional";

    private final String tokenConfigurado;

    public TokenInternoFilter(@Value("${CALCULADORA_INTERNAL_TOKEN:}") String tokenConfigurado) {
        this.tokenConfigurado = tokenConfigurado.trim();
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String caminho = request.getRequestURI();
        String contexto = request.getContextPath();
        if (!contexto.isEmpty() && caminho.startsWith(contexto)) {
            caminho = caminho.substring(contexto.length());
        }
        return !caminho.equals(PREFIXO_PROTEGIDO) && !caminho.startsWith(PREFIXO_PROTEGIDO + "/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (tokenValido(request.getHeader(HEADER))) {
            filterChain.doFilter(request, response);
            return;
        }
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"error\": \"unauthorized\"}");
    }

    private boolean tokenValido(String tokenRecebido) {
        if (tokenConfigurado.isEmpty() || tokenRecebido == null) {
            return false;
        }
        return MessageDigest.isEqual(
                tokenRecebido.getBytes(StandardCharsets.UTF_8),
                tokenConfigurado.getBytes(StandardCharsets.UTF_8));
    }

}
