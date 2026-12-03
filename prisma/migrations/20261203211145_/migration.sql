/*
  Warnings:

  - A unique constraint covering the columns `[hotelId,email]` on the table `Funcionario` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "Funcionario_hotelId_usuario_key";

-- CreateIndex
CREATE UNIQUE INDEX "Funcionario_hotelId_email_key" ON "Funcionario"("hotelId", "email");
