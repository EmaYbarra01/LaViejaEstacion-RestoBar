INSERT INTO mesas (numero,capacidad,ubicacion,estado,codigo_qr)
VALUES
  (1,2,'Salón','Libre',''),
  (2,2,'Salón','Libre',''),
  (3,2,'Salón','Libre',''),
  (4,2,'Salón','Libre',''),
  (5,2,'Salón','Libre',''),
  (6,2,'Salón','Libre',''),
  (7,2,'Salón','Libre',''),
  (8,2,'Salón','Libre',''),
  (9,4,'Salón','Libre',''),
  (10,4,'Salón','Libre',''),
  (11,4,'Salón','Libre',''),
  (12,4,'Salón','Libre',''),
  (13,8,'Patio Exterior','Libre',''),
  (14,8,'Patio Exterior','Libre',''),
  (15,8,'Patio Exterior','Libre',''),
  (16,8,'Patio Exterior','Libre','')
ON DUPLICATE KEY UPDATE
  capacidad=VALUES(capacidad),
  ubicacion=VALUES(ubicacion);

ALTER TABLE mesas ALTER COLUMN ubicacion SET DEFAULT 'Salón';

UPDATE reservas r
JOIN mesas m ON m.id=r.mesa_id
SET r.mesa_id=NULL
WHERE r.estado IN ('Pendiente','Confirmada')
  AND r.comensales > m.capacidad
  AND r.fecha >= DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '-03:00'));
