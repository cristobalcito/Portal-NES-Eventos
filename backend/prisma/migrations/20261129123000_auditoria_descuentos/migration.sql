ALTER TABLE "PlanEspecifico"
ADD COLUMN "descuentoAnterior" DOUBLE PRECISION,
ADD COLUMN "descuentoAprobadoPor" TEXT,
ADD COLUMN "descuentoAprobadoEn" TIMESTAMP(3),
ADD COLUMN "motivoDescuento" TEXT;
