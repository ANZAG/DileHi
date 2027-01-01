-- Die Startseite des Mitgliederbereichs hat eine Farbfläche statt eines Fotos.
-- Ein Bildplatz, der nichts bewirkt, führt in der Verwaltung nur in die Irre.
-- Ein eigenes Bild, das jemand dort eingesetzt hat, bleibt.
delete from public.site_images
where slot = 'mitgliederbereich' and storage_path = '/vereinszeichen/lager.webp';
