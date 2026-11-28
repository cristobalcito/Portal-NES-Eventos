CREATE TABLE "asignacion_inventario_evento" (
    "id" SERIAL NOT NULL,
    "planEspecificoId" INTEGER NOT NULL,
    "inventarioId" INTEGER NOT NULL,
    "cantidad" INTEGER NOT NULL,

    CONSTRAINT "asignacion_inventario_evento_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "asignacion_inventario_evento_planEspecificoId_inventarioId_key"
ON "asignacion_inventario_evento"("planEspecificoId", "inventarioId");

CREATE INDEX "asignacion_inventario_evento_inventarioId_idx"
ON "asignacion_inventario_evento"("inventarioId");

ALTER TABLE "asignacion_inventario_evento"
ADD CONSTRAINT "asignacion_inventario_evento_planEspecificoId_fkey"
FOREIGN KEY ("planEspecificoId") REFERENCES "PlanEspecifico"("idPE")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "asignacion_inventario_evento"
ADD CONSTRAINT "asignacion_inventario_evento_inventarioId_fkey"
FOREIGN KEY ("inventarioId") REFERENCES "inventario"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
