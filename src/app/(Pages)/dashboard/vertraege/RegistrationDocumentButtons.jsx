"use client";

import { Landmark } from "lucide-react";
import { SEPA_FORM, sepaDefaults } from "@/lib/sepaMandate";
import { VOLLMACHT_FORM, vollmachtDefaults } from "@/lib/zulassungsvollmacht";
import PrintableFormButton from "./PrintableFormButton";

export default function RegistrationDocumentButtons({ buyer, vehicle }) {
  return (
    <>
      <PrintableFormButton form={VOLLMACHT_FORM} defaults={vollmachtDefaults(buyer, vehicle)} />
      <PrintableFormButton form={SEPA_FORM} defaults={sepaDefaults(buyer, vehicle?.plate)} icon={Landmark} />
    </>
  );
}
