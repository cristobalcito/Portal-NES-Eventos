ALTER TABLE "Vehiculo" RENAME COLUMN "matricula" TO "patente";

ALTER TABLE "Vehiculo"
ADD COLUMN "tipoAuto" TEXT NOT NULL DEFAULT 'No especificado',
ADD COLUMN "revisionTecnica" TEXT,
ADD COLUMN "antecedentes" TEXT,
ADD COLUMN "permisoCirculacion" TEXT,
ADD COLUMN "tipoLicencia" TEXT NOT NULL DEFAULT 'Clase B',
ADD COLUMN "enMantencion" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "actualizadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "Vehiculo"
SET "tipoAuto" = COALESCE(NULLIF(BTRIM("especificaciones"), ''), 'No especificado');

ALTER TABLE "Vehiculo"
ALTER COLUMN "tipoAuto" DROP DEFAULT,
ALTER COLUMN "tipoLicencia" DROP DEFAULT,
ALTER COLUMN "actualizadoEn" DROP DEFAULT;

ALTER TABLE "PersonalEventual"
ADD COLUMN "licencias" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "ReservaVehiculo" (
    "id" SERIAL NOT NULL,
    "vehiculoPatente" TEXT NOT NULL,
    "conductorRut" TEXT NOT NULL,
    "planEspecificoId" INTEGER NOT NULL,
    "fechaReserva" DATE NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'RESERVADO',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReservaVehiculo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReservaVehiculo_vehiculoPatente_planEspecificoId_key"
ON "ReservaVehiculo"("vehiculoPatente", "planEspecificoId");

CREATE UNIQUE INDEX "ReservaVehiculo_vehiculoPatente_fechaReserva_key"
ON "ReservaVehiculo"("vehiculoPatente", "fechaReserva");

ALTER TABLE "ReservaVehiculo"
ADD CONSTRAINT "ReservaVehiculo_vehiculoPatente_fkey"
FOREIGN KEY ("vehiculoPatente") REFERENCES "Vehiculo"("patente")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReservaVehiculo"
ADD CONSTRAINT "ReservaVehiculo_conductorRut_fkey"
FOREIGN KEY ("conductorRut") REFERENCES "Usuario"("rut")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ReservaVehiculo"
ADD CONSTRAINT "ReservaVehiculo_planEspecificoId_fkey"
FOREIGN KEY ("planEspecificoId") REFERENCES "PlanEspecifico"("idPE")
ON DELETE CASCADE ON UPDATE CASCADE;
