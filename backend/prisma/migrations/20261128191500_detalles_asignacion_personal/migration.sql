CREATE TABLE "AsignacionPersonal" (
    "id" SERIAL NOT NULL,
    "personalRut" TEXT NOT NULL,
    "planEspecificoId" INTEGER NOT NULL,
    "rolAsignado" TEXT NOT NULL DEFAULT 'Operativo',
    "descripcionTrabajo" TEXT,
    "sueldoAsignado" INTEGER,
    "fechaAsignacion" DATE NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AsignacionPersonal_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AsignacionPersonal_personalRut_planEspecificoId_key"
ON "AsignacionPersonal"("personalRut", "planEspecificoId");

CREATE UNIQUE INDEX "AsignacionPersonal_personalRut_fechaAsignacion_key"
ON "AsignacionPersonal"("personalRut", "fechaAsignacion");

ALTER TABLE "AsignacionPersonal"
ADD CONSTRAINT "AsignacionPersonal_personalRut_fkey"
FOREIGN KEY ("personalRut") REFERENCES "PersonalEventual"("rut")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AsignacionPersonal"
ADD CONSTRAINT "AsignacionPersonal_planEspecificoId_fkey"
FOREIGN KEY ("planEspecificoId") REFERENCES "PlanEspecifico"("idPE")
ON DELETE CASCADE ON UPDATE CASCADE;
