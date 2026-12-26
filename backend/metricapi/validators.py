import functools


def gather_exception(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):

        try:
            r = func(*args, **kwargs)
        except Exception as e:
            raise MetricValidationError(e)

        return r

    return wrapper


class MetricValidationError(Exception):
    pass


class MetricValueDataValidator:
    @staticmethod
    @gather_exception
    def check_number_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)

        float(data_value)

        return True

    @staticmethod
    @gather_exception
    def check_percentage_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)
        float(data_value)

        if (
            not (isinstance(data_value, float) or isinstance(data_value, int))
            or data_value < 0
        ):
            raise ValueError

        return True

    @staticmethod
    @gather_exception
    def check_label_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)

        if not isinstance(data_value, str):
            raise ValueError

        return True

    @staticmethod
    @gather_exception
    def check_list_of_label_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)
        # let's assert that data_value is a list
        assert isinstance(data_value, list)

        assert all([isinstance(x, str) for x in data_value])

        return True

    @staticmethod
    @gather_exception
    def check_list_of_number_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)
        # let's assert that data_value is a list
        assert isinstance(data_value, list)

        assert all([isinstance(x, int) or isinstance(x, float) for x in data_value])

        return True

    @staticmethod
    @gather_exception
    def check_list_of_label_and_boolean_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)

        if not isinstance(data_value, list):
            raise ValueError

        for s in data_value:
            if not isinstance(s, dict) or len(s) != 2:
                raise ValueError

            if not isinstance(s["label"], str) or not isinstance(s["value"], bool):
                raise ValueError

        return True

    @staticmethod
    @gather_exception
    def check_list_of_label_number_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)

        if not isinstance(data_value, list):
            raise ValueError

        for s in data_value:
            if not isinstance(s, dict) or len(s) != 2:
                raise ValueError

            if not isinstance(s["label"], str) or not (
                isinstance(s["value"], int) or isinstance(s["value"], float)
            ):
                raise ValueError

        return True

    @staticmethod
    @gather_exception
    def check_list_of_label_percentage_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)

        if not isinstance(data_value, list):
            raise ValueError

        for s in data_value:
            if not isinstance(s, dict) or len(s) != 2:
                raise ValueError

            if (
                not isinstance(s["label"], str)
                or not (isinstance(s["value"], int) or isinstance(s["value"], float))
                or s["value"] < 0
            ):
                raise ValueError

        return True

    @staticmethod
    @gather_exception
    def check_list_of_label_text_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)
        assert isinstance(data_value, list)

        assert all([isinstance(x["label"], str) for x in data_value])
        assert all([isinstance(x["value"], str) for x in data_value])

        return True

    @staticmethod
    @gather_exception
    def check_object_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        metric = kwargs.get("metric")
        assert isinstance(metric_data, dict)

        if not metric.structure:
            raise ValueError

        _types = {
            "str": str,
            "int": int,
            "float": float,
            "number": (int, float),
            "list": list,
            "dict": dict,
            "object": dict,
            "date": str,
        }

        def _validate(data_dict, struct_dict, parent_path=""):
            for field, type_desc in struct_dict.items():
                current_path = f"{parent_path}.{field}" if parent_path else field

                # Nested object structure
                if isinstance(type_desc, dict):
                    if field not in data_dict:
                        raise ValueError(f"Champ manquant: '{current_path}'")
                    value = data_dict.get(field)
                    if not isinstance(value, dict):
                        raise ValueError(
                            f"Champ invalide: '{current_path}' (attendu: object, reçu: {type(value).__name__})"
                        )
                    _validate(value, type_desc, current_path)
                    continue

                expected_type = _types.get(type_desc)
                if expected_type is None:
                    raise ValueError(
                        f"Type '{type_desc}' non pris en charge pour le champ '{current_path}'"
                    )

                if field not in data_dict:
                    raise ValueError(f"Champ manquant: '{current_path}'")

                value = data_dict.get(field)
                if not isinstance(value, expected_type):
                    raise ValueError(
                        f"Champ invalide: '{current_path}' (attendu: {type_desc}, reçu: {type(value).__name__})"
                    )

        _validate(metric_data, metric.structure)

        return True

    @staticmethod
    @gather_exception
    def check_image_data(*args, **kwargs) -> bool:
        metric_data = kwargs.get("data")
        data_value = metric_data.get("value", None)

        if not isinstance(data_value, list):
            raise ValueError

        for s in data_value:
            if not isinstance(s, dict):
                raise ValueError

            if not isinstance(s["link"], str) or not isinstance(s["description"], str):
                raise ValueError

        return True


metric_value_validator = MetricValueDataValidator()
