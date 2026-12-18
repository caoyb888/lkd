package com.laikuang.archive.common.util;

import com.laikuang.archive.common.constant.ResultCode;
import com.laikuang.archive.common.exception.BusinessException;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.Locale;
import java.util.Map;

/**
 * 电子原文上传白名单校验。
 *
 * 只允许 pdf / docx / xlsx / zip / jpg / jpeg / png。扩展名和文件头魔数必须同时匹配，
 * 防止把可执行文件改个后缀就传上来。docx、xlsx 本质是 zip 包，文件头与 zip 相同。
 */
public final class UploadFileValidator {

    private static final byte[] PDF = {'%', 'P', 'D', 'F'};
    private static final byte[] ZIP = {'P', 'K', 0x03, 0x04};
    private static final byte[] JPG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};

    private static final Map<String, byte[]> MAGIC = Map.of(
            "pdf", PDF,
            "docx", ZIP,
            "xlsx", ZIP,
            "zip", ZIP,
            "jpg", JPG,
            "jpeg", JPG,
            "png", PNG);

    public static final String ALLOWED_DESC = "pdf、docx、xlsx、zip、jpg、png";

    private UploadFileValidator() {
    }

    /** 返回小写扩展名；不在白名单或内容与扩展名不符时抛出业务异常。 */
    public static String validate(MultipartFile file, String originalName) {
        String ext = extension(originalName);
        byte[] magic = MAGIC.get(ext);
        if (magic == null) {
            throw new BusinessException(ResultCode.PARAM_ERROR,
                    "不支持的文件类型，只允许上传 " + ALLOWED_DESC);
        }
        byte[] head = new byte[magic.length];
        int read;
        try (InputStream in = file.getInputStream()) {
            read = in.readNBytes(head, 0, head.length);
        } catch (IOException e) {
            throw new BusinessException(ResultCode.PARAM_ERROR, "无法读取上传文件");
        }
        if (read < magic.length || !Arrays.equals(head, magic)) {
            throw new BusinessException(ResultCode.PARAM_ERROR,
                    "文件内容与扩展名 ." + ext + " 不符，请上传真实的 " + ALLOWED_DESC + " 文件");
        }
        return ext;
    }

    static String extension(String name) {
        if (name == null) {
            return "";
        }
        int dot = name.lastIndexOf('.');
        return dot < 0 ? "" : name.substring(dot + 1).toLowerCase(Locale.ROOT);
    }
}
