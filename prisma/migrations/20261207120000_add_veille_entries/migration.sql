-- CreateTable
CREATE TABLE "veille_entries" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL,
    "resume" TEXT NOT NULL DEFAULT '',
    "lien" TEXT NOT NULL DEFAULT '',
    "actions" TEXT NOT NULL DEFAULT '[]',
    "statut" TEXT NOT NULL DEFAULT 'a_faire',
    "notes" TEXT NOT NULL DEFAULT '',
    "formation_id" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "veille_entries_formation_id_fkey" FOREIGN KEY ("formation_id") REFERENCES "formations" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "veille_entries_date_idx" ON "veille_entries"("date");

-- CreateIndex
CREATE INDEX "veille_entries_type_idx" ON "veille_entries"("type");

