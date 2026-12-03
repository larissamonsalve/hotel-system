-- 1. Adiciona a coluna usuario (inicialmente opcional) e torna email opcional
ALTER TABLE "Funcionario" ADD COLUMN "usuario" TEXT;
ALTER TABLE "Funcionario" ALTER COLUMN "email" DROP NOT NULL;

-- 2. Preenche usuario temporário para os 2 registros já existentes
UPDATE "Funcionario"
SET "usuario" = LOWER(SPLIT_PART(COALESCE("email", "id"), '@', 1)) || '_' || SUBSTRING("id", 1, 4)
WHERE "usuario" IS NULL;

-- 3. Torna usuario obrigatório
ALTER TABLE "Funcionario" ALTER COLUMN "usuario" SET NOT NULL;

-- 4. Substitui a chave única multi-tenant de (hotelId, email) para (hotelId, usuario)
DROP INDEX IF EXISTS "Funcionario_hotelId_email_key";
CREATE UNIQUE INDEX IF NOT EXISTS "Funcionario_hotelId_usuario_key" ON "Funcionario"("hotelId", "usuario");