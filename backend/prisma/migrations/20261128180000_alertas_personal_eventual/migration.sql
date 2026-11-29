ALTER TABLE "Alerta" ADD COLUMN "personalEventualRut" TEXT;

ALTER TABLE "Alerta"
ADD CONSTRAINT "Alerta_personalEventualRut_fkey"
FOREIGN KEY ("personalEventualRut") REFERENCES "PersonalEventual"("rut")
ON DELETE CASCADE ON UPDATE CASCADE;
