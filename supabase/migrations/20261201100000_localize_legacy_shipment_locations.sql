UPDATE public.shipment_events
SET location = CASE
  WHEN btrim(location) = 'Service logistique' THEN 'Centro logístico'
  ELSE regexp_replace(location, '\mCentre[[:space:]]+(LC[[:space:]]+Laurent([[:space:]]+Crash[[:space:]]+Autos)?|FedEx)\M', 'Centro FedEx', 'gi')
END
WHERE btrim(location) = 'Service logistique'
   OR location ~* '\mCentre[[:space:]]+(LC[[:space:]]+Laurent([[:space:]]+Crash[[:space:]]+Autos)?|FedEx)\M';
