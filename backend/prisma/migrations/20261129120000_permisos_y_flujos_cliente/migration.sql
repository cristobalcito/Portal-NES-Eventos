ALTER TABLE "PlanEspecifico"
ADD COLUMN "aprobacionFinalPor" TEXT,
ADD COLUMN "aprobacionFinalEn" TIMESTAMP(3),
ADD COLUMN "actaAceptadaEn" TIMESTAMP(3),
ADD COLUMN "actaNombre" TEXT,
ADD COLUMN "actaRut" TEXT;

ALTER TABLE "EncuestaSatisfaccion"
ADD COLUMN "planEspecificoId" INTEGER;

CREATE UNIQUE INDEX "EncuestaSatisfaccion_planEspecificoId_key"
ON "EncuestaSatisfaccion"("planEspecificoId");

ALTER TABLE "EncuestaSatisfaccion"
ADD CONSTRAINT "EncuestaSatisfaccion_planEspecificoId_fkey"
FOREIGN KEY ("planEspecificoId") REFERENCES "PlanEspecifico"("idPE")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PagoEvento" (
    "id" SERIAL NOT NULL,
    "planEspecificoId" INTEGER NOT NULL,
    "clienteRut" TEXT NOT NULL,
    "monto" DOUBLE PRECISION NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'PAGADO',
    "codigoAutorizacion" TEXT NOT NULL,
    "metodoPago" TEXT NOT NULL,
    "banco" TEXT,
    "ultimos4Digitos" TEXT,
    "cuotas" INTEGER NOT NULL DEFAULT 1,
    "simulado" BOOLEAN NOT NULL DEFAULT true,
    "fechaPago" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reembolsadoEn" TIMESTAMP(3),
    "reembolsadoPor" TEXT,

    CONSTRAINT "PagoEvento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PagoEvento_codigoAutorizacion_key"
ON "PagoEvento"("codigoAutorizacion");
CREATE INDEX "PagoEvento_planEspecificoId_idx"
ON "PagoEvento"("planEspecificoId");
CREATE INDEX "PagoEvento_clienteRut_idx"
ON "PagoEvento"("clienteRut");

ALTER TABLE "PagoEvento"
ADD CONSTRAINT "PagoEvento_planEspecificoId_fkey"
FOREIGN KEY ("planEspecificoId") REFERENCES "PlanEspecifico"("idPE")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PagoEvento"
ADD CONSTRAINT "PagoEvento_clienteRut_fkey"
FOREIGN KEY ("clienteRut") REFERENCES "Cliente"("rut")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AsignacionPersonal"
ADD COLUMN "confirmadaEn" TIMESTAMP(3);

ALTER TABLE "mantencion"
ALTER COLUMN "aprobadoPor" DROP NOT NULL,
ADD COLUMN "estadoAprobacion" TEXT NOT NULL DEFAULT 'PENDIENTE';

UPDATE "mantencion"
SET "estadoAprobacion" = 'PENDIENTE';
