import { cabinet } from "../../lib/practice";
import { MedicalDisclosure } from "./disclosure";
import { mapProducts } from "./face-data";
import { FaceEditor } from "./face-editor";
import "./medical.css";

export async function FaceCard({ appointmentId, status }: { appointmentId: string; status: string }) {
  if (status !== "booked") return null;
  const products = await cabinet((sql) => mapProducts(sql, appointmentId));
  return (
    <MedicalDisclosure id="medical-face" summary="Карта лица" icon="syringe">
      {products.length ? (
        <FaceEditor appointmentId={appointmentId} products={products} />
      ) : (
        <p className="small muted">
          Для карты нужен препарат. На завершённом приёме доступны препараты из списания.
        </p>
      )}
    </MedicalDisclosure>
  );
}
