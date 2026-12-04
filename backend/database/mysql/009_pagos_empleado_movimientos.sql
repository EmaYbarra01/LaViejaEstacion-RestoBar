SET time_zone='+00:00';

SET @unique_pagos_empleado = (
 SELECT index_name
 FROM information_schema.statistics
 WHERE table_schema=DATABASE()
   AND table_name='pagos_empleado'
   AND non_unique=0
   AND index_name<>'PRIMARY'
 GROUP BY index_name
 HAVING GROUP_CONCAT(column_name ORDER BY seq_in_index SEPARATOR ',')='empleado_id,mes,anio'
 LIMIT 1
);
SET @ddl=IF(@unique_pagos_empleado IS NULL,'SELECT 1',
 CONCAT('ALTER TABLE pagos_empleado DROP INDEX `',@unique_pagos_empleado,'`'));
PREPARE migracion_stmt FROM @ddl;
EXECUTE migracion_stmt;
DEALLOCATE PREPARE migracion_stmt;

SET @ddl=IF(
 (SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema=DATABASE() AND table_name='pagos_empleado' AND column_name='fecha_registro')=0,
 'ALTER TABLE pagos_empleado ADD COLUMN fecha_registro DATETIME(3) NULL AFTER fecha_pago',
 'SELECT 1'
);
PREPARE migracion_stmt FROM @ddl;
EXECUTE migracion_stmt;
DEALLOCATE PREPARE migracion_stmt;

SET @ddl=IF(
 (SELECT COUNT(*) FROM information_schema.statistics
  WHERE table_schema=DATABASE() AND table_name='pagos_empleado'
    AND index_name='idx_pagos_empleado_periodo')=0,
 'ALTER TABLE pagos_empleado ADD INDEX idx_pagos_empleado_periodo (empleado_id,anio,mes)',
 'SELECT 1'
);
PREPARE migracion_stmt FROM @ddl;
EXECUTE migracion_stmt;
DEALLOCATE PREPARE migracion_stmt;
