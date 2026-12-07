#include <cups/cups.h>
#include <cups/ipp.h>
#include <ctype.h>
#include <stdio.h>
#include <string.h>

#define MAX_PRINTER_NAME 256
#define MAX_ATTRIBUTE_VALUES 64
#define MAX_ATTRIBUTE_TEXT 120

static int valid_printer_name(const char *name) {
    size_t length;
    const unsigned char *cursor;
    if (name == NULL) return 0;
    length = strlen(name);
    if (length == 0 || length > MAX_PRINTER_NAME) return 0;
    for (cursor = (const unsigned char *)name; *cursor; cursor++) {
        if (*cursor < 0x20 || *cursor == 0x7f) return 0;
    }
    return 1;
}

static void print_json_string(const char *value) {
    const unsigned char *cursor;
    putchar('"');
    for (cursor = (const unsigned char *)(value ? value : ""); *cursor; cursor++) {
        switch (*cursor) {
            case '"': fputs("\\\"", stdout); break;
            case '\\': fputs("\\\\", stdout); break;
            case '\b': fputs("\\b", stdout); break;
            case '\f': fputs("\\f", stdout); break;
            case '\n': fputs("\\n", stdout); break;
            case '\r': fputs("\\r", stdout); break;
            case '\t': fputs("\\t", stdout); break;
            default:
                if (*cursor < 0x20) printf("\\u%04x", (unsigned int)*cursor);
                else putchar((int)*cursor);
        }
    }
    putchar('"');
}

static ipp_attribute_t *supported_attribute(cups_dest_t *dest, cups_dinfo_t *info, const char *name) {
    return cupsFindDestSupported(CUPS_HTTP_DEFAULT, dest, info, name);
}

static int print_boolean_attribute(const char *name, ipp_attribute_t *attribute, int *has_previous) {
    if (attribute == NULL || ippGetCount(attribute) < 1 || ippGetValueTag(attribute) != IPP_TAG_BOOLEAN) return 0;
    if (*has_previous) putchar(',');
    print_json_string(name);
    printf(":%s", ippGetBoolean(attribute, 0) ? "true" : "false");
    *has_previous = 1;
    return 1;
}

static int print_string_list_attribute(const char *name, ipp_attribute_t *attribute, int *has_previous) {
    ipp_tag_t tag;
    int count;
    int index;
    int printed = 0;
    if (attribute == NULL) return 0;
    tag = ippGetValueTag(attribute);
    if (tag != IPP_TAG_KEYWORD && tag != IPP_TAG_NAME && tag != IPP_TAG_TEXT) return 0;
    count = ippGetCount(attribute);
    if (count < 1 || count > MAX_ATTRIBUTE_VALUES) return 0;
    if (*has_previous) putchar(',');
    print_json_string(name);
    fputs(": [", stdout);
    for (index = 0; index < count; index++) {
        const char *value = ippGetString(attribute, index, NULL);
        size_t length;
        if (value == NULL) continue;
        length = strlen(value);
        if (length == 0 || length > MAX_ATTRIBUTE_TEXT) continue;
        if (printed++) putchar(',');
        print_json_string(value);
    }
    fputs("]", stdout);
    *has_previous = 1;
    return 1;
}

static int print_integer_list_attribute(const char *name, ipp_attribute_t *attribute, int *has_previous) {
    ipp_tag_t tag;
    int count;
    int index;
    int printed = 0;
    if (attribute == NULL) return 0;
    tag = ippGetValueTag(attribute);
    if (tag != IPP_TAG_INTEGER && tag != IPP_TAG_ENUM) return 0;
    count = ippGetCount(attribute);
    if (count < 1 || count > MAX_ATTRIBUTE_VALUES) return 0;
    if (*has_previous) putchar(',');
    print_json_string(name);
    fputs(": [", stdout);
    for (index = 0; index < count; index++) {
        int value = ippGetInteger(attribute, index);
        if (value < 1 || value > 100000) continue;
        if (printed++) putchar(',');
        printf("%d", value);
    }
    fputs("]", stdout);
    *has_previous = 1;
    return 1;
}

static int print_copies_range(ipp_attribute_t *attribute, int *has_previous) {
    int upper = 0;
    int lower;
    if (attribute == NULL || ippGetValueTag(attribute) != IPP_TAG_RANGE || ippGetCount(attribute) != 1) return 0;
    lower = ippGetRange(attribute, 0, &upper);
    if (lower < 1 || upper < lower || upper > 100000) return 0;
    if (*has_previous) putchar(',');
    print_json_string("copies-supported");
    printf(":\"%d-%d\"", lower, upper);
    *has_previous = 1;
    return 1;
}

static void print_capabilities(cups_dest_t *dest, cups_dinfo_t *info) {
    int has_previous = 0;
    print_boolean_attribute("color-supported", supported_attribute(dest, info, "color-supported"), &has_previous);
    print_string_list_attribute("sides-supported", supported_attribute(dest, info, "sides-supported"), &has_previous);
    print_integer_list_attribute("number-up-supported", supported_attribute(dest, info, "number-up-supported"), &has_previous);
    print_string_list_attribute("media-supported", supported_attribute(dest, info, "media-supported"), &has_previous);
    print_copies_range(supported_attribute(dest, info, "copies-supported"), &has_previous);
    print_string_list_attribute("multiple-document-handling-supported", supported_attribute(dest, info, "multiple-document-handling-supported"), &has_previous);
    print_boolean_attribute("page-ranges-supported", supported_attribute(dest, info, "page-ranges-supported"), &has_previous);
    print_integer_list_attribute("orientation-requested-supported", supported_attribute(dest, info, "orientation-requested-supported"), &has_previous);
}

int main(int argc, char **argv) {
    int index;
    int first = 1;
    if (argc == 2 && strcmp(argv[1], "--self-test") == 0) {
        fputs("{\"printers\":[]}\\n", stdout);
        return 0;
    }
    if (argc < 2 || argc > 65) return 2;
    fputs("{\"printers\":[", stdout);
    for (index = 1; index < argc; index++) {
        cups_dest_t *dest = NULL;
        cups_dinfo_t *info = NULL;
        if (!valid_printer_name(argv[index])) continue;
        if (!first) putchar(',');
        first = 0;
        fputs("{\"name\":", stdout);
        print_json_string(argv[index]);
        fputs(",\"capabilities\":", stdout);
        dest = cupsGetNamedDest(CUPS_HTTP_DEFAULT, argv[index], NULL);
        if (dest != NULL) {
            info = cupsCopyDestInfo(CUPS_HTTP_DEFAULT, dest);
        }
        if (info != NULL) {
            putchar('{');
            print_capabilities(dest, info);
            putchar('}');
            cupsFreeDestInfo(info);
        } else {
            fputs("null", stdout);
        }
        if (dest != NULL) cupsFreeDests(1, dest);
        putchar('}');
    }
    fputs("]}\n", stdout);
    return 0;
}
