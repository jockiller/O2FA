import * as $protobuf from "protobufjs";
import Long = require("long");
/** Properties of an OtpParameters. */
export interface IOtpParameters {

    /** OtpParameters secret */
    secret?: (Uint8Array|null);

    /** OtpParameters name */
    name?: (string|null);

    /** OtpParameters issuer */
    issuer?: (string|null);

    /** OtpParameters algorithm */
    algorithm?: (number|null);

    /** OtpParameters digits */
    digits?: (number|null);

    /** OtpParameters type */
    type?: (number|null);

    /** OtpParameters counter */
    counter?: (number|Long|null);
}

/** Represents an OtpParameters. */
export class OtpParameters implements IOtpParameters {

    /**
     * Constructs a new OtpParameters.
     * @param [properties] Properties to set
     */
    constructor(properties?: IOtpParameters);

    /** OtpParameters secret. */
    public secret: Uint8Array;

    /** OtpParameters name. */
    public name: string;

    /** OtpParameters issuer. */
    public issuer: string;

    /** OtpParameters algorithm. */
    public algorithm: number;

    /** OtpParameters digits. */
    public digits: number;

    /** OtpParameters type. */
    public type: number;

    /** OtpParameters counter. */
    public counter: (number|Long);

    /**
     * Creates a new OtpParameters instance using the specified properties.
     * @param [properties] Properties to set
     * @returns OtpParameters instance
     */
    public static create(properties?: IOtpParameters): OtpParameters;

    /**
     * Encodes the specified OtpParameters message. Does not implicitly {@link OtpParameters.verify|verify} messages.
     * @param message OtpParameters message or plain object to encode
     * @param [writer] Writer to encode to
     * @returns Writer
     */
    public static encode(message: IOtpParameters, writer?: $protobuf.Writer): $protobuf.Writer;

    /**
     * Encodes the specified OtpParameters message, length delimited. Does not implicitly {@link OtpParameters.verify|verify} messages.
     * @param message OtpParameters message or plain object to encode
     * @param [writer] Writer to encode to
     * @returns Writer
     */
    public static encodeDelimited(message: IOtpParameters, writer?: $protobuf.Writer): $protobuf.Writer;

    /**
     * Decodes an OtpParameters message from the specified reader or buffer.
     * @param reader Reader or buffer to decode from
     * @param [length] Message length if known beforehand
     * @returns OtpParameters
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): OtpParameters;

    /**
     * Decodes an OtpParameters message from the specified reader or buffer, length delimited.
     * @param reader Reader or buffer to decode from
     * @returns OtpParameters
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): OtpParameters;

    /**
     * Verifies an OtpParameters message.
     * @param message Plain object to verify
     * @returns `null` if valid, otherwise the reason why it is not
     */
    public static verify(message: { [k: string]: any }): (string|null);

    /**
     * Creates an OtpParameters message from a plain object. Also converts values to their respective internal types.
     * @param object Plain object
     * @returns OtpParameters
     */
    public static fromObject(object: { [k: string]: any }): OtpParameters;

    /**
     * Creates a plain object from an OtpParameters message. Also converts values to other types if specified.
     * @param message OtpParameters
     * @param [options] Conversion options
     * @returns Plain object
     */
    public static toObject(message: OtpParameters, options?: $protobuf.IConversionOptions): { [k: string]: any };

    /**
     * Converts this OtpParameters to JSON.
     * @returns JSON object
     */
    public toJSON(): { [k: string]: any };

    /**
     * Gets the default type url for OtpParameters
     * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
     * @returns The default type url
     */
    public static getTypeUrl(typeUrlPrefix?: string): string;
}

/** Properties of a MigrationPayload. */
export interface IMigrationPayload {

    /** MigrationPayload otpParameters */
    otpParameters?: (IOtpParameters[]|null);

    /** MigrationPayload version */
    version?: (number|null);

    /** MigrationPayload batchSize */
    batchSize?: (number|null);

    /** MigrationPayload batchIndex */
    batchIndex?: (number|null);

    /** MigrationPayload batchId */
    batchId?: (number|null);
}

/** Represents a MigrationPayload. */
export class MigrationPayload implements IMigrationPayload {

    /**
     * Constructs a new MigrationPayload.
     * @param [properties] Properties to set
     */
    constructor(properties?: IMigrationPayload);

    /** MigrationPayload otpParameters. */
    public otpParameters: IOtpParameters[];

    /** MigrationPayload version. */
    public version: number;

    /** MigrationPayload batchSize. */
    public batchSize: number;

    /** MigrationPayload batchIndex. */
    public batchIndex: number;

    /** MigrationPayload batchId. */
    public batchId: number;

    /**
     * Creates a new MigrationPayload instance using the specified properties.
     * @param [properties] Properties to set
     * @returns MigrationPayload instance
     */
    public static create(properties?: IMigrationPayload): MigrationPayload;

    /**
     * Encodes the specified MigrationPayload message. Does not implicitly {@link MigrationPayload.verify|verify} messages.
     * @param message MigrationPayload message or plain object to encode
     * @param [writer] Writer to encode to
     * @returns Writer
     */
    public static encode(message: IMigrationPayload, writer?: $protobuf.Writer): $protobuf.Writer;

    /**
     * Encodes the specified MigrationPayload message, length delimited. Does not implicitly {@link MigrationPayload.verify|verify} messages.
     * @param message MigrationPayload message or plain object to encode
     * @param [writer] Writer to encode to
     * @returns Writer
     */
    public static encodeDelimited(message: IMigrationPayload, writer?: $protobuf.Writer): $protobuf.Writer;

    /**
     * Decodes a MigrationPayload message from the specified reader or buffer.
     * @param reader Reader or buffer to decode from
     * @param [length] Message length if known beforehand
     * @returns MigrationPayload
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    public static decode(reader: ($protobuf.Reader|Uint8Array), length?: number): MigrationPayload;

    /**
     * Decodes a MigrationPayload message from the specified reader or buffer, length delimited.
     * @param reader Reader or buffer to decode from
     * @returns MigrationPayload
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    public static decodeDelimited(reader: ($protobuf.Reader|Uint8Array)): MigrationPayload;

    /**
     * Verifies a MigrationPayload message.
     * @param message Plain object to verify
     * @returns `null` if valid, otherwise the reason why it is not
     */
    public static verify(message: { [k: string]: any }): (string|null);

    /**
     * Creates a MigrationPayload message from a plain object. Also converts values to their respective internal types.
     * @param object Plain object
     * @returns MigrationPayload
     */
    public static fromObject(object: { [k: string]: any }): MigrationPayload;

    /**
     * Creates a plain object from a MigrationPayload message. Also converts values to other types if specified.
     * @param message MigrationPayload
     * @param [options] Conversion options
     * @returns Plain object
     */
    public static toObject(message: MigrationPayload, options?: $protobuf.IConversionOptions): { [k: string]: any };

    /**
     * Converts this MigrationPayload to JSON.
     * @returns JSON object
     */
    public toJSON(): { [k: string]: any };

    /**
     * Gets the default type url for MigrationPayload
     * @param [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
     * @returns The default type url
     */
    public static getTypeUrl(typeUrlPrefix?: string): string;
}
