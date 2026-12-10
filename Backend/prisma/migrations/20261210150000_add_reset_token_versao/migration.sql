-- Versão do token de reset de senha: cada confirm-reset bem-sucedido incrementa
-- o valor, invalidando tokens emitidos antes (inclusive reutilização do mesmo).
ALTER TABLE "usuario" ADD COLUMN "reset_token_versao" INTEGER NOT NULL DEFAULT 0;
