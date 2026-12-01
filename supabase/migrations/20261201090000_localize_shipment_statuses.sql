ALTER TABLE public.shipments ALTER COLUMN current_status SET DEFAULT 'En preparación';

UPDATE public.shipments AS shipment
SET current_status = labels.localized
FROM (VALUES
  ('En préparation', 'En preparación'),
  ('Véhicule pris en charge', 'Paquete recolectado'),
  ('En route', 'En tránsito'),
  ('Arrivé à destination', 'Llegó a destino'),
  ('Livré', 'Entregado')
) AS labels(legacy, localized)
WHERE shipment.current_status = labels.legacy;

UPDATE public.shipment_events AS event
SET title = labels.localized
FROM (VALUES
  ('Livraison en cours', 'En tránsito'),
  ('Véhicule pris en charge', 'Paquete recolectado'),
  ('Dossier confirmé', 'Envío registrado'),
  ('Dossier créé', 'Envío registrado')
) AS labels(legacy, localized)
WHERE event.title = labels.legacy;

UPDATE public.shipment_events AS event
SET description = labels.localized
FROM (VALUES
  ('Votre véhicule est en route vers sa destination finale.', 'El paquete va camino a su destino.'),
  ('Le véhicule a été chargé et sécurisé par notre équipe.', 'El centro logístico recibió el paquete.'),
  ('Votre demande de transport a bien été enregistrée.', 'Se registró la solicitud de envío.'),
  ('Le dossier de transport a été créé.', 'Se registró el envío.')
) AS labels(legacy, localized)
WHERE event.description = labels.legacy;
