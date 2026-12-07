import { IDataObject, IExecuteFunctions, INodeProperties } from "n8n-workflow";
export type ParamType = "string" | "number" | "boolean" | "options" | "json" | "csv" | "contacts";
export interface Param {
    key: string;
    label: string;
    type: ParamType;
    in: "path" | "qs" | "body";
    required?: boolean;
    default?: string | number | boolean;
    options?: {
        name: string;
        value: string | number;
    }[];
    description?: string;
    placeholder?: string;
}
export interface Operation {
    value: string;
    name: string;
    action: string;
    description?: string;
    method: "GET" | "POST" | "PUT" | "DELETE";
    path: string;
    params: Param[];
}
export interface Resource {
    value: string;
    label: string;
    operations: Operation[];
}
export declare function resourceOperationOptions(r: Resource): INodeProperties;
export declare function resourceFields(r: Resource): INodeProperties[];
export declare function executeResource(r: Resource, context: IExecuteFunctions, i: number, operation: string): Promise<IDataObject | IDataObject[]>;
export declare const idParam: (label?: string) => Param;
export declare const orderByParams: Param[];
export declare const searchParam: Param;
export declare const priorityParam: Param;
//# sourceMappingURL=engine.d.ts.map