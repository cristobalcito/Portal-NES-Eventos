/*
  Warnings:

  - You are about to drop the column `conductor` on the `Vehiculo` table. All the data in the column will be lost.
  - You are about to drop the column `especificaciones` on the `Vehiculo` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Vehiculo" DROP COLUMN "conductor",
DROP COLUMN "especificaciones";
