-- CreateTable
CREATE TABLE "simulacao_fiscal" (
    "id" SERIAL NOT NULL,
    "id_cliente" INTEGER NOT NULL,
    "id_usuario" INTEGER NOT NULL,
    "regime" VARCHAR(30) NOT NULL,
    "payload_entrada" JSONB NOT NULL,
    "resultado" JSONB NOT NULL,
    "total_ibs" DECIMAL(15,2),
    "total_cbs" DECIMAL(15,2),
    "total_is" DECIMAL(15,2),
    "total_geral" DECIMAL(15,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "simulacao_fiscal_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "simulacao_fiscal" ADD CONSTRAINT "simulacao_fiscal_id_cliente_fkey" FOREIGN KEY ("id_cliente") REFERENCES "cliente"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulacao_fiscal" ADD CONSTRAINT "simulacao_fiscal_id_usuario_fkey" FOREIGN KEY ("id_usuario") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
