import { cabinet } from "../../lib/practice";
import { LazyFaceEditor, MedicalDisclosure } from "./disclosure";
import { mapProducts } from "./face-data";
import "./medical.css";

export async function FaceCard({ appointmentId, status }: { appointmentId: string; status: string }) {
  if (status !== "booked") return null;
  const products = await cabinet((sql) => mapProducts(sql, appointmentId));
  return (
    <MedicalDisclosure defer id="medical-face" summary="Карта лица" icon="syringe">
      {products.length ? (
        <LazyFaceEditor appointmentId={appointmentId} products={products} />
      ) : (
        <p className="small muted">
          Для карты нужен препарат. На завершённом приёме доступны препараты из списания.
        </p>
      )}
    </MedicalDisclosure>
  );
}
