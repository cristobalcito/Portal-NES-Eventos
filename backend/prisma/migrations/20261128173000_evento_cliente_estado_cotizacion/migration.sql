ALTER TABLE "PlanEspecifico"
ADD COLUMN "estadoCotizacion" TEXT NOT NULL DEFAULT 'COTIZADO',
ADD COLUMN "clienteRut" TEXT;

ALTER TABLE "PlanEspecifico"
ADD CONSTRAINT "PlanEspecifico_clienteRut_fkey"
FOREIGN KEY ("clienteRut") REFERENCES "Cliente"("rut")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "PlanEspecifico_clienteRut_idx" ON "PlanEspecifico"("clienteRut");
