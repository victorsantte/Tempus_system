# Calculadoras RTC — CBS/IBS (Receita Federal do Brasil)

Código de terceiros incorporado ("vendorizado") ao repositório Tempus, sem
submódulo git e sem histórico próprio: o conteúdo foi clonado e a pasta `.git`
de cada repositório foi removida.

> ⚠️ O arquivo `docs/exemplos.md` do repositório `simples-nacional` contém
> conteúdo duplicado do repositório `regime-regular` (endpoint e porta
> incorretos). O endpoint real e testado é
> `POST /api/calculadora/observabilidade/simples-nacional` na porta 8082.
> Ver payload de exemplo validado em 2026-12-03 no histórico do projeto.

## Origem e autoria

| Pasta | Repositório original | Licença |
| --- | --- | --- |
| `regime-regular/` | https://github.com/ReceitaFederal/calculadora-rtc-regime-regular | MIT — Copyright (c) 2026 Receita Federal do Brasil |
| `simples-nacional/` | https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional | MIT — Copyright (c) 2026 Receita Federal do Brasil |

A licença MIT de cada projeto está preservada no arquivo `LICENSE` da
respectiva pasta. Ao redistribuir ou reutilizar esse código, mantenha o aviso
de copyright e a licença originais.

## Por que estão aqui

Os dois serviços apoiam o **Simulador de Transição Tributária** do Tempus
(CBS / IBS / IS, LC 214/2025): o Tempus envia os dados da operação e recebe o
resultado do cálculo.

Ambos são executados como serviços isolados, cada um em seu próprio container
(`calculadora-regime-regular` na porta 8080 e `calculadora-simples-nacional` na
porta 8082), conforme o `docker-compose.yml` da raiz do projeto.

## O que foi alterado

A **lógica de cálculo não foi modificada**. As únicas alterações são de
empacotamento e infraestrutura:

- `Dockerfile` e `.dockerignore` em cada pasta (build multi-stage, JDK 25 →
  JRE 25, usuário não-root).
- `simples-nacional/flyway/`: cópia da pasta `flyway/` de `regime-regular/`,
  exigida pelo passo 3 do README oficial do Simples Nacional para gerar o banco
  SQLite compartilhado. Serve apenas ao build da imagem; nenhum script foi
  editado.
- Remoção das pastas `.git` (ver acima).

## Banco de dados (importante)

As duas aplicações usam **SQLite embarcado**, não PostgreSQL. O arquivo
`calculadora/db/calculadora-pro.db` **não** é versionado: ele é gerado durante o
build da imagem pelo Flyway, com:

```bash
./mvnw flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf --errors
```

O Flyway não roda ao iniciar a aplicação; quem gera o `.db` é o Dockerfile.
Cada imagem leva sua própria cópia do banco e funciona sozinha.
