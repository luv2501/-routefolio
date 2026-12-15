-- AlterTable
ALTER TABLE "sandbox_transports" ADD COLUMN     "arrival_city" TEXT,
ADD COLUMN     "arrival_code" TEXT,
ADD COLUMN     "arrival_terminal" TEXT,
ADD COLUMN     "onward_transfer_note" TEXT,
ADD COLUMN     "origin_code" TEXT,
ADD COLUMN     "origin_terminal" TEXT;

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "selected_hotel_id" UUID,
ADD COLUMN     "selected_transport_id" UUID;

-- CreateIndex
CREATE INDEX "trips_selected_hotel_id_idx" ON "trips"("selected_hotel_id");

-- CreateIndex
CREATE INDEX "trips_selected_transport_id_idx" ON "trips"("selected_transport_id");

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_selected_hotel_id_fkey" FOREIGN KEY ("selected_hotel_id") REFERENCES "sandbox_hotels"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_selected_transport_id_fkey" FOREIGN KEY ("selected_transport_id") REFERENCES "sandbox_transports"("id") ON DELETE SET NULL ON UPDATE CASCADE;
