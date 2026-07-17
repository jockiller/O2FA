/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars*/
import $protobuf from "protobufjs/minimal.js";

// Common aliases
const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;

// Exported root namespace
const $root = $protobuf.roots["default"] || ($protobuf.roots["default"] = {});

export const OtpParameters = $root.OtpParameters = (() => {

    /**
     * Properties of an OtpParameters.
     * @exports IOtpParameters
     * @interface IOtpParameters
     * @property {Uint8Array|null} [secret] OtpParameters secret
     * @property {string|null} [name] OtpParameters name
     * @property {string|null} [issuer] OtpParameters issuer
     * @property {number|null} [algorithm] OtpParameters algorithm
     * @property {number|null} [digits] OtpParameters digits
     * @property {number|null} [type] OtpParameters type
     * @property {number|Long|null} [counter] OtpParameters counter
     */

    /**
     * Constructs a new OtpParameters.
     * @exports OtpParameters
     * @classdesc Represents an OtpParameters.
     * @implements IOtpParameters
     * @constructor
     * @param {IOtpParameters=} [properties] Properties to set
     */
    function OtpParameters(properties) {
        if (properties)
            for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                if (properties[keys[i]] != null && keys[i] !== "__proto__")
                    this[keys[i]] = properties[keys[i]];
    }

    /**
     * OtpParameters secret.
     * @member {Uint8Array} secret
     * @memberof OtpParameters
     * @instance
     */
    const C = OtpParameters;
    OtpParameters.prototype.secret = $util.newBuffer([]);

    /**
     * OtpParameters name.
     * @member {string} name
     * @memberof OtpParameters
     * @instance
     */
    OtpParameters.prototype.name = "";

    /**
     * OtpParameters issuer.
     * @member {string} issuer
     * @memberof OtpParameters
     * @instance
     */
    OtpParameters.prototype.issuer = "";

    /**
     * OtpParameters algorithm.
     * @member {number} algorithm
     * @memberof OtpParameters
     * @instance
     */
    OtpParameters.prototype.algorithm = 0;

    /**
     * OtpParameters digits.
     * @member {number} digits
     * @memberof OtpParameters
     * @instance
     */
    OtpParameters.prototype.digits = 0;

    /**
     * OtpParameters type.
     * @member {number} type
     * @memberof OtpParameters
     * @instance
     */
    OtpParameters.prototype.type = 0;

    /**
     * OtpParameters counter.
     * @member {number|Long} counter
     * @memberof OtpParameters
     * @instance
     */
    OtpParameters.prototype.counter = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

    /**
     * Creates a new OtpParameters instance using the specified properties.
     * @function create
     * @memberof OtpParameters
     * @static
     * @param {IOtpParameters=} [properties] Properties to set
     * @returns {OtpParameters} OtpParameters instance
     */
    OtpParameters.create = function create(properties) {
        return new OtpParameters(properties);
    };

    /**
     * Encodes the specified OtpParameters message. Does not implicitly {@link OtpParameters.verify|verify} messages.
     * @function encode
     * @memberof OtpParameters
     * @static
     * @param {IOtpParameters} message OtpParameters message or plain object to encode
     * @param {$protobuf.Writer} [writer] Writer to encode to
     * @returns {$protobuf.Writer} Writer
     */
    OtpParameters.encode = function encode(message, writer, q) {
        if (!writer)
            writer = $Writer.create();
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            throw Error("max depth exceeded");
        if (message.secret != null && Object.hasOwnProperty.call(message, "secret") && message.secret.length)
            writer.uint32(/* id 1, wireType 2 =*/10).bytes(message.secret);
        if (message.name != null && Object.hasOwnProperty.call(message, "name") && message.name !== "")
            writer.uint32(/* id 2, wireType 2 =*/18).string(message.name);
        if (message.issuer != null && Object.hasOwnProperty.call(message, "issuer") && message.issuer !== "")
            writer.uint32(/* id 3, wireType 2 =*/26).string(message.issuer);
        if (message.algorithm != null && Object.hasOwnProperty.call(message, "algorithm") && message.algorithm !== 0)
            writer.uint32(/* id 4, wireType 0 =*/32).int32(message.algorithm);
        if (message.digits != null && Object.hasOwnProperty.call(message, "digits") && message.digits !== 0)
            writer.uint32(/* id 5, wireType 0 =*/40).int32(message.digits);
        if (message.type != null && Object.hasOwnProperty.call(message, "type") && message.type !== 0)
            writer.uint32(/* id 6, wireType 0 =*/48).int32(message.type);
        if (message.counter != null && Object.hasOwnProperty.call(message, "counter") && (typeof message.counter === "object" ? message.counter.low || message.counter.high : message.counter !== 0))
            writer.uint32(/* id 7, wireType 0 =*/56).int64(message.counter);
        if (message.$unknowns != null && Object.hasOwnProperty.call(message, "$unknowns"))
            for (let i = 0; i < message.$unknowns.length; ++i)
                writer.raw(message.$unknowns[i]);
        return writer;
    };

    /**
     * Encodes the specified OtpParameters message, length delimited. Does not implicitly {@link OtpParameters.verify|verify} messages.
     * @function encodeDelimited
     * @memberof OtpParameters
     * @static
     * @param {IOtpParameters} message OtpParameters message or plain object to encode
     * @param {$protobuf.Writer} [writer] Writer to encode to
     * @returns {$protobuf.Writer} Writer
     */
    OtpParameters.encodeDelimited = function encodeDelimited(message, writer) {
        return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
    };

    /**
     * Decodes an OtpParameters message from the specified reader or buffer.
     * @function decode
     * @memberof OtpParameters
     * @static
     * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
     * @param {number} [length] Message length if known beforehand
     * @returns {OtpParameters} OtpParameters
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    OtpParameters.decode = function decode(reader, length, z, q, g) {
        if (!(reader instanceof $Reader))
            reader = $Reader.create(reader);
        if (q === undefined)
            q = 0;
        if (q > $Reader.recursionLimit)
            throw Error("max depth exceeded");
        let end = length === undefined ? reader.len : reader.pos + length, message = g || new C(), v;
        while (reader.pos < end) {
            let s = reader.pos;
            let tag = reader.tag();
            if (tag === z) {
                z = undefined;
                break;
            }
            let u = tag & 7;
            switch (tag >>>= 3) {
            case 1: {
                    if (u !== 2)
                        break;
                    if ((v = reader.bytes()).length)
                        message.secret = v;
                    else
                        delete message.secret;
                    continue;
                }
            case 2: {
                    if (u !== 2)
                        break;
                    if ((v = reader.stringVerify()).length)
                        message.name = v;
                    else
                        delete message.name;
                    continue;
                }
            case 3: {
                    if (u !== 2)
                        break;
                    if ((v = reader.stringVerify()).length)
                        message.issuer = v;
                    else
                        delete message.issuer;
                    continue;
                }
            case 4: {
                    if (u !== 0)
                        break;
                    if (v = reader.int32())
                        message.algorithm = v;
                    else
                        delete message.algorithm;
                    continue;
                }
            case 5: {
                    if (u !== 0)
                        break;
                    if (v = reader.int32())
                        message.digits = v;
                    else
                        delete message.digits;
                    continue;
                }
            case 6: {
                    if (u !== 0)
                        break;
                    if (v = reader.int32())
                        message.type = v;
                    else
                        delete message.type;
                    continue;
                }
            case 7: {
                    if (u !== 0)
                        break;
                    if (typeof (v = reader.int64()) === "object" ? v.low || v.high : v !== 0)
                        message.counter = v;
                    else
                        delete message.counter;
                    continue;
                }
            }
            reader.skipType(u, q, tag);
            if (!reader.discardUnknown) {
                $util.makeProp(message, "$unknowns", false);
                (message.$unknowns || (message.$unknowns = [])).push(reader.raw(s, reader.pos));
            }
        }
        if (z !== undefined)
            throw Error("missing end group");
        return message;
    };

    /**
     * Decodes an OtpParameters message from the specified reader or buffer, length delimited.
     * @function decodeDelimited
     * @memberof OtpParameters
     * @static
     * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
     * @returns {OtpParameters} OtpParameters
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    OtpParameters.decodeDelimited = function decodeDelimited(reader) {
        if (!(reader instanceof $Reader))
            reader = new $Reader(reader);
        return this.decode(reader, reader.uint32());
    };

    /**
     * Verifies an OtpParameters message.
     * @function verify
     * @memberof OtpParameters
     * @static
     * @param {Object.<string,*>} message Plain object to verify
     * @returns {string|null} `null` if valid, otherwise the reason why it is not
     */
    OtpParameters.verify = function verify(message, q) {
        if (typeof message !== "object" || message === null)
            return "object expected";
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            return "max depth exceeded";
        if (message.secret != null && Object.hasOwnProperty.call(message, "secret"))
            if (!(message.secret && typeof message.secret.length === "number" || $util.isString(message.secret)))
                return "secret: buffer expected";
        if (message.name != null && Object.hasOwnProperty.call(message, "name"))
            if (!$util.isString(message.name))
                return "name: string expected";
        if (message.issuer != null && Object.hasOwnProperty.call(message, "issuer"))
            if (!$util.isString(message.issuer))
                return "issuer: string expected";
        if (message.algorithm != null && Object.hasOwnProperty.call(message, "algorithm"))
            if (!$util.isInteger(message.algorithm))
                return "algorithm: integer expected";
        if (message.digits != null && Object.hasOwnProperty.call(message, "digits"))
            if (!$util.isInteger(message.digits))
                return "digits: integer expected";
        if (message.type != null && Object.hasOwnProperty.call(message, "type"))
            if (!$util.isInteger(message.type))
                return "type: integer expected";
        if (message.counter != null && Object.hasOwnProperty.call(message, "counter"))
            if (!$util.isInteger(message.counter) && !(message.counter && $util.isInteger(message.counter.low) && $util.isInteger(message.counter.high)))
                return "counter: integer|Long expected";
        return null;
    };

    /**
     * Creates an OtpParameters message from a plain object. Also converts values to their respective internal types.
     * @function fromObject
     * @memberof OtpParameters
     * @static
     * @param {Object.<string,*>} object Plain object
     * @returns {OtpParameters} OtpParameters
     */
    OtpParameters.fromObject = function fromObject(object, q) {
        if (object instanceof C)
            return object;
        if (!$util.isObject(object))
            throw TypeError(".OtpParameters: object expected");
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            throw Error("max depth exceeded");
        let message = new C();
        if (object.secret != null)
            if (object.secret.length)
                if (typeof object.secret === "string")
                    $util.base64.decode(object.secret, message.secret = $util.newBuffer($util.base64.length(object.secret)), 0);
                else if (object.secret.length >= 0)
                    message.secret = object.secret;
        if (object.name != null)
            if (typeof object.name !== "string" || object.name.length)
                message.name = String(object.name);
        if (object.issuer != null)
            if (typeof object.issuer !== "string" || object.issuer.length)
                message.issuer = String(object.issuer);
        if (object.algorithm != null)
            if (Number(object.algorithm) !== 0)
                message.algorithm = object.algorithm | 0;
        if (object.digits != null)
            if (Number(object.digits) !== 0)
                message.digits = object.digits | 0;
        if (object.type != null)
            if (Number(object.type) !== 0)
                message.type = object.type | 0;
        if (object.counter != null)
            if (typeof object.counter === "object" ? object.counter.low || object.counter.high : Number(object.counter) !== 0)
                if ($util.Long)
                    message.counter = $util.Long.fromValue(object.counter, false);
                else if (typeof object.counter === "string")
                    message.counter = parseInt(object.counter, 10);
                else if (typeof object.counter === "number")
                    message.counter = object.counter;
                else if (typeof object.counter === "object")
                    message.counter = new $util.LongBits(object.counter.low >>> 0, object.counter.high >>> 0).toNumber();
        return message;
    };

    /**
     * Creates a plain object from an OtpParameters message. Also converts values to other types if specified.
     * @function toObject
     * @memberof OtpParameters
     * @static
     * @param {OtpParameters} message OtpParameters
     * @param {$protobuf.IConversionOptions} [options] Conversion options
     * @returns {Object.<string,*>} Plain object
     */
    OtpParameters.toObject = function toObject(message, options, q) {
        if (!options)
            options = {};
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            throw Error("max depth exceeded");
        let object = {};
        if (options.defaults) {
            if (options.bytes === String)
                object.secret = "";
            else {
                object.secret = [];
                if (options.bytes !== Array)
                    object.secret = $util.newBuffer(object.secret);
            }
            object.name = "";
            object.issuer = "";
            object.algorithm = 0;
            object.digits = 0;
            object.type = 0;
            if ($util.Long) {
                let long = new $util.Long(0, 0, false);
                object.counter = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
            } else
                object.counter = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
        }
        if (message.secret != null && Object.hasOwnProperty.call(message, "secret"))
            object.secret = options.bytes === String ? $util.base64.encode(message.secret, 0, message.secret.length) : options.bytes === Array ? Array.prototype.slice.call(message.secret) : message.secret;
        if (message.name != null && Object.hasOwnProperty.call(message, "name"))
            object.name = message.name;
        if (message.issuer != null && Object.hasOwnProperty.call(message, "issuer"))
            object.issuer = message.issuer;
        if (message.algorithm != null && Object.hasOwnProperty.call(message, "algorithm"))
            object.algorithm = message.algorithm;
        if (message.digits != null && Object.hasOwnProperty.call(message, "digits"))
            object.digits = message.digits;
        if (message.type != null && Object.hasOwnProperty.call(message, "type"))
            object.type = message.type;
        if (message.counter != null && Object.hasOwnProperty.call(message, "counter"))
            if (typeof BigInt !== "undefined" && options.longs === BigInt)
                object.counter = typeof message.counter === "number" ? BigInt(message.counter) : $util.Long.fromBits(message.counter.low >>> 0, message.counter.high >>> 0, false).toBigInt();
            else if (typeof message.counter === "number")
                object.counter = options.longs === String ? String(message.counter) : message.counter;
            else
                object.counter = options.longs === String ? $util.Long.prototype.toString.call(message.counter) : options.longs === Number ? new $util.LongBits(message.counter.low >>> 0, message.counter.high >>> 0).toNumber() : message.counter;
        return object;
    };

    /**
     * Converts this OtpParameters to JSON.
     * @function toJSON
     * @memberof OtpParameters
     * @instance
     * @returns {Object.<string,*>} JSON object
     */
    OtpParameters.prototype.toJSON = function toJSON() {
        return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
    };

    /**
     * Gets the default type url for OtpParameters
     * @function getTypeUrl
     * @memberof OtpParameters
     * @static
     * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
     * @returns {string} The default type url
     */
    OtpParameters.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
        if (typeUrlPrefix === undefined) {
            typeUrlPrefix = "type.googleapis.com";
        }
        return typeUrlPrefix + "/OtpParameters";
    };

    return OtpParameters;
})();

export const MigrationPayload = $root.MigrationPayload = (() => {

    /**
     * Properties of a MigrationPayload.
     * @exports IMigrationPayload
     * @interface IMigrationPayload
     * @property {Array.<IOtpParameters>|null} [otpParameters] MigrationPayload otpParameters
     * @property {number|null} [version] MigrationPayload version
     * @property {number|null} [batchSize] MigrationPayload batchSize
     * @property {number|null} [batchIndex] MigrationPayload batchIndex
     * @property {number|null} [batchId] MigrationPayload batchId
     */

    /**
     * Constructs a new MigrationPayload.
     * @exports MigrationPayload
     * @classdesc Represents a MigrationPayload.
     * @implements IMigrationPayload
     * @constructor
     * @param {IMigrationPayload=} [properties] Properties to set
     */
    function MigrationPayload(properties) {
        this.otpParameters = [];
        if (properties)
            for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                if (properties[keys[i]] != null && keys[i] !== "__proto__")
                    this[keys[i]] = properties[keys[i]];
    }

    /**
     * MigrationPayload otpParameters.
     * @member {Array.<IOtpParameters>} otpParameters
     * @memberof MigrationPayload
     * @instance
     */
    const C = MigrationPayload;
    MigrationPayload.prototype.otpParameters = $util.emptyArray;

    /**
     * MigrationPayload version.
     * @member {number} version
     * @memberof MigrationPayload
     * @instance
     */
    MigrationPayload.prototype.version = 0;

    /**
     * MigrationPayload batchSize.
     * @member {number} batchSize
     * @memberof MigrationPayload
     * @instance
     */
    MigrationPayload.prototype.batchSize = 0;

    /**
     * MigrationPayload batchIndex.
     * @member {number} batchIndex
     * @memberof MigrationPayload
     * @instance
     */
    MigrationPayload.prototype.batchIndex = 0;

    /**
     * MigrationPayload batchId.
     * @member {number} batchId
     * @memberof MigrationPayload
     * @instance
     */
    MigrationPayload.prototype.batchId = 0;

    /**
     * Creates a new MigrationPayload instance using the specified properties.
     * @function create
     * @memberof MigrationPayload
     * @static
     * @param {IMigrationPayload=} [properties] Properties to set
     * @returns {MigrationPayload} MigrationPayload instance
     */
    MigrationPayload.create = function create(properties) {
        return new MigrationPayload(properties);
    };

    /**
     * Encodes the specified MigrationPayload message. Does not implicitly {@link MigrationPayload.verify|verify} messages.
     * @function encode
     * @memberof MigrationPayload
     * @static
     * @param {IMigrationPayload} message MigrationPayload message or plain object to encode
     * @param {$protobuf.Writer} [writer] Writer to encode to
     * @returns {$protobuf.Writer} Writer
     */
    MigrationPayload.encode = function encode(message, writer, q) {
        if (!writer)
            writer = $Writer.create();
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            throw Error("max depth exceeded");
        if (message.otpParameters != null && message.otpParameters.length)
            for (let i = 0; i < message.otpParameters.length; ++i)
                $root.OtpParameters.encode(message.otpParameters[i], writer.uint32(/* id 1, wireType 2 =*/10).fork(), q + 1).ldelim();
        if (message.version != null && Object.hasOwnProperty.call(message, "version") && message.version !== 0)
            writer.uint32(/* id 2, wireType 0 =*/16).int32(message.version);
        if (message.batchSize != null && Object.hasOwnProperty.call(message, "batchSize") && message.batchSize !== 0)
            writer.uint32(/* id 3, wireType 0 =*/24).int32(message.batchSize);
        if (message.batchIndex != null && Object.hasOwnProperty.call(message, "batchIndex") && message.batchIndex !== 0)
            writer.uint32(/* id 4, wireType 0 =*/32).int32(message.batchIndex);
        if (message.batchId != null && Object.hasOwnProperty.call(message, "batchId") && message.batchId !== 0)
            writer.uint32(/* id 5, wireType 0 =*/40).int32(message.batchId);
        if (message.$unknowns != null && Object.hasOwnProperty.call(message, "$unknowns"))
            for (let i = 0; i < message.$unknowns.length; ++i)
                writer.raw(message.$unknowns[i]);
        return writer;
    };

    /**
     * Encodes the specified MigrationPayload message, length delimited. Does not implicitly {@link MigrationPayload.verify|verify} messages.
     * @function encodeDelimited
     * @memberof MigrationPayload
     * @static
     * @param {IMigrationPayload} message MigrationPayload message or plain object to encode
     * @param {$protobuf.Writer} [writer] Writer to encode to
     * @returns {$protobuf.Writer} Writer
     */
    MigrationPayload.encodeDelimited = function encodeDelimited(message, writer) {
        return this.encode(message, writer && writer.len ? writer.fork() : writer).ldelim();
    };

    /**
     * Decodes a MigrationPayload message from the specified reader or buffer.
     * @function decode
     * @memberof MigrationPayload
     * @static
     * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
     * @param {number} [length] Message length if known beforehand
     * @returns {MigrationPayload} MigrationPayload
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    MigrationPayload.decode = function decode(reader, length, z, q, g) {
        if (!(reader instanceof $Reader))
            reader = $Reader.create(reader);
        if (q === undefined)
            q = 0;
        if (q > $Reader.recursionLimit)
            throw Error("max depth exceeded");
        let end = length === undefined ? reader.len : reader.pos + length, message = g || new C(), v;
        while (reader.pos < end) {
            let s = reader.pos;
            let tag = reader.tag();
            if (tag === z) {
                z = undefined;
                break;
            }
            let u = tag & 7;
            switch (tag >>>= 3) {
            case 1: {
                    if (u !== 2)
                        break;
                    if (!(message.otpParameters && message.otpParameters.length))
                        message.otpParameters = [];
                    message.otpParameters.push($root.OtpParameters.decode(reader, reader.uint32(), undefined, q + 1));
                    continue;
                }
            case 2: {
                    if (u !== 0)
                        break;
                    if (v = reader.int32())
                        message.version = v;
                    else
                        delete message.version;
                    continue;
                }
            case 3: {
                    if (u !== 0)
                        break;
                    if (v = reader.int32())
                        message.batchSize = v;
                    else
                        delete message.batchSize;
                    continue;
                }
            case 4: {
                    if (u !== 0)
                        break;
                    if (v = reader.int32())
                        message.batchIndex = v;
                    else
                        delete message.batchIndex;
                    continue;
                }
            case 5: {
                    if (u !== 0)
                        break;
                    if (v = reader.int32())
                        message.batchId = v;
                    else
                        delete message.batchId;
                    continue;
                }
            }
            reader.skipType(u, q, tag);
            if (!reader.discardUnknown) {
                $util.makeProp(message, "$unknowns", false);
                (message.$unknowns || (message.$unknowns = [])).push(reader.raw(s, reader.pos));
            }
        }
        if (z !== undefined)
            throw Error("missing end group");
        return message;
    };

    /**
     * Decodes a MigrationPayload message from the specified reader or buffer, length delimited.
     * @function decodeDelimited
     * @memberof MigrationPayload
     * @static
     * @param {$protobuf.Reader|Uint8Array} reader Reader or buffer to decode from
     * @returns {MigrationPayload} MigrationPayload
     * @throws {Error} If the payload is not a reader or valid buffer
     * @throws {$protobuf.util.ProtocolError} If required fields are missing
     */
    MigrationPayload.decodeDelimited = function decodeDelimited(reader) {
        if (!(reader instanceof $Reader))
            reader = new $Reader(reader);
        return this.decode(reader, reader.uint32());
    };

    /**
     * Verifies a MigrationPayload message.
     * @function verify
     * @memberof MigrationPayload
     * @static
     * @param {Object.<string,*>} message Plain object to verify
     * @returns {string|null} `null` if valid, otherwise the reason why it is not
     */
    MigrationPayload.verify = function verify(message, q) {
        if (typeof message !== "object" || message === null)
            return "object expected";
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            return "max depth exceeded";
        if (message.otpParameters != null && Object.hasOwnProperty.call(message, "otpParameters")) {
            if (!Array.isArray(message.otpParameters))
                return "otpParameters: array expected";
            for (let i = 0; i < message.otpParameters.length; ++i) {
                let error = $root.OtpParameters.verify(message.otpParameters[i], q + 1);
                if (error)
                    return "otpParameters." + error;
            }
        }
        if (message.version != null && Object.hasOwnProperty.call(message, "version"))
            if (!$util.isInteger(message.version))
                return "version: integer expected";
        if (message.batchSize != null && Object.hasOwnProperty.call(message, "batchSize"))
            if (!$util.isInteger(message.batchSize))
                return "batchSize: integer expected";
        if (message.batchIndex != null && Object.hasOwnProperty.call(message, "batchIndex"))
            if (!$util.isInteger(message.batchIndex))
                return "batchIndex: integer expected";
        if (message.batchId != null && Object.hasOwnProperty.call(message, "batchId"))
            if (!$util.isInteger(message.batchId))
                return "batchId: integer expected";
        return null;
    };

    /**
     * Creates a MigrationPayload message from a plain object. Also converts values to their respective internal types.
     * @function fromObject
     * @memberof MigrationPayload
     * @static
     * @param {Object.<string,*>} object Plain object
     * @returns {MigrationPayload} MigrationPayload
     */
    MigrationPayload.fromObject = function fromObject(object, q) {
        if (object instanceof C)
            return object;
        if (!$util.isObject(object))
            throw TypeError(".MigrationPayload: object expected");
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            throw Error("max depth exceeded");
        let message = new C();
        if (object.otpParameters) {
            if (!Array.isArray(object.otpParameters))
                throw TypeError(".MigrationPayload.otpParameters: array expected");
            message.otpParameters = Array(object.otpParameters.length);
            for (let i = 0; i < object.otpParameters.length; ++i) {
                if (!$util.isObject(object.otpParameters[i]))
                    throw TypeError(".MigrationPayload.otpParameters: object expected");
                message.otpParameters[i] = $root.OtpParameters.fromObject(object.otpParameters[i], q + 1);
            }
        }
        if (object.version != null)
            if (Number(object.version) !== 0)
                message.version = object.version | 0;
        if (object.batchSize != null)
            if (Number(object.batchSize) !== 0)
                message.batchSize = object.batchSize | 0;
        if (object.batchIndex != null)
            if (Number(object.batchIndex) !== 0)
                message.batchIndex = object.batchIndex | 0;
        if (object.batchId != null)
            if (Number(object.batchId) !== 0)
                message.batchId = object.batchId | 0;
        return message;
    };

    /**
     * Creates a plain object from a MigrationPayload message. Also converts values to other types if specified.
     * @function toObject
     * @memberof MigrationPayload
     * @static
     * @param {MigrationPayload} message MigrationPayload
     * @param {$protobuf.IConversionOptions} [options] Conversion options
     * @returns {Object.<string,*>} Plain object
     */
    MigrationPayload.toObject = function toObject(message, options, q) {
        if (!options)
            options = {};
        if (q === undefined)
            q = 0;
        if (q > $util.recursionLimit)
            throw Error("max depth exceeded");
        let object = {};
        if (options.arrays || options.defaults)
            object.otpParameters = [];
        if (options.defaults) {
            object.version = 0;
            object.batchSize = 0;
            object.batchIndex = 0;
            object.batchId = 0;
        }
        if (message.otpParameters && message.otpParameters.length) {
            object.otpParameters = Array(message.otpParameters.length);
            for (let j = 0; j < message.otpParameters.length; ++j)
                object.otpParameters[j] = $root.OtpParameters.toObject(message.otpParameters[j], options, q + 1);
        }
        if (message.version != null && Object.hasOwnProperty.call(message, "version"))
            object.version = message.version;
        if (message.batchSize != null && Object.hasOwnProperty.call(message, "batchSize"))
            object.batchSize = message.batchSize;
        if (message.batchIndex != null && Object.hasOwnProperty.call(message, "batchIndex"))
            object.batchIndex = message.batchIndex;
        if (message.batchId != null && Object.hasOwnProperty.call(message, "batchId"))
            object.batchId = message.batchId;
        return object;
    };

    /**
     * Converts this MigrationPayload to JSON.
     * @function toJSON
     * @memberof MigrationPayload
     * @instance
     * @returns {Object.<string,*>} JSON object
     */
    MigrationPayload.prototype.toJSON = function toJSON() {
        return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
    };

    /**
     * Gets the default type url for MigrationPayload
     * @function getTypeUrl
     * @memberof MigrationPayload
     * @static
     * @param {string} [typeUrlPrefix] your custom typeUrlPrefix(default "type.googleapis.com")
     * @returns {string} The default type url
     */
    MigrationPayload.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
        if (typeUrlPrefix === undefined) {
            typeUrlPrefix = "type.googleapis.com";
        }
        return typeUrlPrefix + "/MigrationPayload";
    };

    return MigrationPayload;
})();

export { $root as default };
