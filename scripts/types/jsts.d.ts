/**
 * Minimal `declare module 'jsts'` shim covering exactly what
 * scripts/lib/basemap-valid.ts uses (jsts 2.7.1, default-import style).
 */
declare module 'jsts' {
  export interface JstsCoordinate {
    x: number;
    y: number;
  }

  export interface JstsGeometry {
    buffer(distance: number): JstsGeometry;
  }

  export interface JstsValidationError {
    getMessage(): string;
    getCoordinate(): JstsCoordinate;
  }

  export interface JstsIsValidOp {
    isValid(): boolean;
    getValidationError(): JstsValidationError | null;
  }

  const jsts: {
    io: {
      GeoJSONReader: new () => {
        read(geojson: unknown): JstsGeometry;
      };
      GeoJSONWriter: new () => {
        write(geometry: JstsGeometry): unknown;
      };
    };
    operation: {
      valid: {
        IsValidOp: new (geometry: JstsGeometry) => JstsIsValidOp;
      };
    };
  };

  export default jsts;
}
